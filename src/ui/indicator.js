// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {listDisplays} from '../runtime/screenBrightness.js';
import {windowApp} from '../runtime/windowBrightness.js';
import {formatArea, NEUTRAL_PERCENT, sharedPercent} from '../shared/brightness.js';
import {
    readAreas,
    readLevels,
    resetBrightness,
    SettingsKey,
    writeAreas,
    writeLevel,
    writeLevels,
} from '../shared/settings.js';
import {displayLabels} from './displayLabel.js';
import {BrightnessSliderItem} from './sliderItem.js';

/**
 * Top-bar menu with sliders for each display, or one for all displays while
 * they are linked, the focused window's application and each saved area.
 * Sliders and the link button write settings; the runtime applies the levels,
 * and the rows follow setting changes made elsewhere.
 */
export const BrightnessIndicator = GObject.registerClass(
    class BrightnessIndicator extends PanelMenu.Button {
        /**
         * @param {object} params - Indicator dependencies.
         * @param {Gio.Settings} params.settings
         * @param {Gio.Icon} params.icon - The top bar button's icon.
         * @param {Gio.Icon} params.linkIcon - The link button's icon while the displays are linked.
         * @param {Gio.Icon} params.unlinkIcon - The link button's icon while they are not.
         * @param {() => void} params.onSelectArea - Called once the menu has closed.
         * @param {(direction: number) => void} params.onStep - Steps the focused window up (1) or down (-1).
         * @param {() => void} params.onOpenPreferences
         */
        constructor({
            settings,
            icon,
            linkIcon,
            unlinkIcon,
            onSelectArea,
            onStep,
            onOpenPreferences,
        }) {
            /* Translators: The top bar button's name for screen readers, not the
               extension's name; translate it. */
            super(0.5, _('Adjust Window Brightness'));
            this._settings = settings;
            this._linkIcon = linkIcon;
            this._unlinkIcon = unlinkIcon;
            this._onStep = onStep;
            this._selectAreaId = 0;
            this.add_style_class_name('adjust-window-brightness-indicator');
            this.menu.actor.add_style_class_name('adjust-window-brightness-menu');

            this.add_child(
                new St.Icon({
                    gicon: icon,
                    style_class: 'system-status-icon',
                }),
            );

            const displaysHeading = new PopupMenu.PopupSeparatorMenuItem(_('Displays'));
            // The link button makes the heading taller than its text.
            displaysHeading.label.y_align = Clutter.ActorAlign.CENTER;
            this._linkButton = new St.Button({
                style_class: 'icon-button adjust-window-brightness-link-button',
                child: new St.Icon(),
                /* Translators: name of the toggle button that makes one slider set every
                   display. */
                accessible_name: _('Link displays'),
                can_focus: true,
                toggle_mode: true,
            });
            this._linkButton.connectObject(
                'clicked',
                () => settings.set_boolean(SettingsKey.LINK_DISPLAYS, this._linkButton.checked),
                this,
            );
            displaysHeading.add_child(this._linkButton);
            this.menu.addMenuItem(displaysHeading);
            this._displaySection = new PopupMenu.PopupMenuSection();
            this.menu.addMenuItem(this._displaySection);
            // {keys, row} for each row, where keys are the displays the row sets: one
            // display per row in listDisplays() order, or all in a single row while linked.
            this._displayRows = [];

            this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Focused Window')));
            // Key of the application the focused-window row adjusts. Null while no
            // adjustable window is focused; the row's slider is then insensitive.
            this._focusedAppKey = null;
            this._focusedRow = new BrightnessSliderItem({
                title: '',
                percent: NEUTRAL_PERCENT,
                onChange: percent =>
                    writeLevel(settings, SettingsKey.APPS, this._focusedAppKey, percent),
            });
            this.menu.addMenuItem(this._focusedRow);

            this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Areas')));
            this.menu.addAction(_('Select Area…'), () => {
                // Activation closes the menu; start once its grab has been released.
                if (this._selectAreaId) GLib.Source.remove(this._selectAreaId);
                this._selectAreaId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                    this._selectAreaId = 0;
                    onSelectArea();
                    return GLib.SOURCE_REMOVE;
                });
            });
            this._areaSection = new PopupMenu.PopupMenuSection();
            this.menu.addMenuItem(this._areaSection);
            this._areaRows = [];

            this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            this.menu.addAction(_('Reset All'), () => resetBrightness(settings));
            this.menu.addAction(_('Settings'), () => onOpenPreferences());

            this._settingsChangedIds = [
                settings.connect(`changed::${SettingsKey.DISPLAYS}`, () => this._syncDisplays()),
                settings.connect(`changed::${SettingsKey.LINK_DISPLAYS}`, () =>
                    this._rebuildDisplays(),
                ),
                settings.connect(`changed::${SettingsKey.APPS}`, () => this._syncFocusedWindow()),
                settings.connect(`changed::${SettingsKey.AREAS}`, () => this._syncAreas()),
            ];
            this._focusWindowId = global.display.connect('notify::focus-window', () =>
                this._syncFocusedWindow(),
            );
            this._monitorsChangedId = Main.layoutManager.connect('monitors-changed', () =>
                this._rebuildDisplays(),
            );
            this.menu.connectObject(
                'open-state-changed',
                (_menu, open) => {
                    if (open) this._syncFocusedWindow();
                },
                this,
            );

            this._rebuildDisplays();
            this._syncFocusedWindow();
            this._syncAreas();
        }

        destroy() {
            if (this._selectAreaId) GLib.Source.remove(this._selectAreaId);
            this._selectAreaId = 0;
            for (const id of this._settingsChangedIds) this._settings.disconnect(id);
            this._settingsChangedIds = null;
            global.display.disconnect(this._focusWindowId);
            Main.layoutManager.disconnect(this._monitorsChangedId);
            this._linkButton = null;
            this._linkIcon = null;
            this._unlinkIcon = null;
            this._displayRows = null;
            this._areaRows = null;
            this._focusedRow = null;
            this._onStep = null;
            this._settings = null;
            super.destroy();
        }

        vfunc_scroll_event(event) {
            const direction = event.get_scroll_direction();
            if (direction === Clutter.ScrollDirection.UP) this._onStep(1);
            else if (direction === Clutter.ScrollDirection.DOWN) this._onStep(-1);
            else return Clutter.EVENT_PROPAGATE;
            return Clutter.EVENT_STOP;
        }

        /**
         * Build one row per display, or a single row for every display while
         * they are linked. One display has nothing to link, whatever the setting.
         */
        _rebuildDisplays() {
            this._displaySection.removeAll();
            const displays = listDisplays();
            const linkable = displays.length > 1;
            const linked = linkable && this._settings.get_boolean(SettingsKey.LINK_DISPLAYS);
            this._linkButton.visible = linkable;
            this._linkButton.checked = linked;
            this._linkButton.child.gicon = linked ? this._linkIcon : this._unlinkIcon;
            const allKeys = displays.map(({key}) => key);
            this._displayRows = linked
                ? [this._createDisplayRow(allKeys, {title: _('All displays')})]
                : displays.map(display => {
                      const {label, accessibleLabel} = displayLabels(display, _);
                      return this._createDisplayRow([display.key], {
                          title: label,
                          titleStyleClass: 'adjust-window-brightness-display-label',
                          accessibleName: accessibleLabel,
                      });
                  });
        }

        /**
         * Add a row whose slider shows and sets the level of the displays with `keys`.
         *
         * @param {string[]} keys
         * @param {object} titleOptions - The row's title, titleStyleClass and accessibleName.
         * @returns {{keys: string[], row: BrightnessSliderItem}} An entry for _displayRows.
         */
        _createDisplayRow(keys, titleOptions) {
            const levels = readLevels(this._settings, SettingsKey.DISPLAYS);
            const row = new BrightnessSliderItem({
                ...titleOptions,
                percent: sharedPercent(levels, keys),
                onChange: percent =>
                    writeLevels(this._settings, SettingsKey.DISPLAYS, keys, percent),
            });
            this._displaySection.addMenuItem(row);
            return {keys, row};
        }

        _syncDisplays() {
            const levels = readLevels(this._settings, SettingsKey.DISPLAYS);
            for (const {keys, row} of this._displayRows)
                row.setPercent(sharedPercent(levels, keys));
        }

        _syncFocusedWindow() {
            const window = global.display.focus_window;
            const app = window ? windowApp(window) : null;
            this._focusedAppKey = app?.key ?? null;
            this._focusedRow.setTitle(app?.name ?? _('No adjustable window is focused'));
            this._focusedRow.setSliderSensitive(app !== null);
            const levels = readLevels(this._settings, SettingsKey.APPS);
            this._focusedRow.setPercent(
                app ? (levels[app.key] ?? NEUTRAL_PERCENT) : NEUTRAL_PERCENT,
            );
        }

        /**
         * Update area rows in place while only levels change, so a slider
         * being dragged keeps its grab; rebuild when areas are added or removed.
         */
        _syncAreas() {
            const areas = readAreas(this._settings);
            if (areas.length !== this._areaRows.length) {
                this._areaSection.removeAll();
                this._areaRows = areas.map((area, index) => this._createAreaRow(area, index));
                return;
            }
            areas.forEach((area, index) => {
                this._areaRows[index].setTitle(formatArea(index, area, _));
                this._areaRows[index].setPercent(area.percent);
            });
        }

        _createAreaRow(area, index) {
            const row = new BrightnessSliderItem({
                title: formatArea(index, area, _),
                percent: area.percent,
                onChange: percent => {
                    const areas = readAreas(this._settings);
                    areas[index].percent = percent;
                    writeAreas(this._settings, areas);
                },
            });
            const removeButton = new St.Button({
                style_class: 'icon-button adjust-window-brightness-remove-button',
                child: new St.Icon({icon_name: 'edit-delete-symbolic'}),
                /* Translators: screen-reader name of the button that deletes a saved screen
                   area. %d is the area's number as its row shows it, such as 1 in “Area 1”. */
                accessible_name: _('Remove area %d').format(index + 1),
                can_focus: true,
            });
            removeButton.connect('clicked', () =>
                writeAreas(
                    this._settings,
                    readAreas(this._settings).filter((_area, other) => other !== index),
                ),
            );
            row.header.add_child(removeButton);
            this._areaSection.addMenuItem(row);
            return row;
        }
    },
);
