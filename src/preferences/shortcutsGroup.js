// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import GObject from 'gi://GObject';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {SettingsKey} from '../shared/settings.js';
import {acceleratorsEqual} from './shortcutValidation.js';
import {ShortcutWidget} from './shortcutWidget.js';

/** One row per global shortcut of the extension. */
export const ShortcutsGroup = GObject.registerClass(
    class ShortcutsGroup extends Adw.PreferencesGroup {
        constructor(settings) {
            super({
                description: _(
                    /* Translators: description above the list of shortcuts. “Brighter” and
                       “dimmer” are its first two shortcuts, which change the brightness. */
                    'Brighter and dimmer change every window of the focused application',
                ),
            });
            this._settings = settings;
            this._settingsChangedIds = [];
            const titles = {
                /* Translators: name of a keyboard shortcut's action: make the focused
                   window brighter. */
                [SettingsKey.BRIGHTER]: _('Brighter focused window'),
                /* Translators: name of a keyboard shortcut's action: make the focused
                   window dimmer. */
                [SettingsKey.DIMMER]: _('Dimmer focused window'),
                /* Translators: name of a keyboard shortcut's action: start dragging out a
                   screen area whose brightness is then adjusted. */
                [SettingsKey.SELECT_AREA]: _('Select an area'),
            };
            this._shortcutKeys = Object.keys(titles);
            for (const key of this._shortcutKeys)
                this.add(this._createShortcutRow(key, titles[key]));
        }

        /** Disconnect from settings once the window closes. */
        release() {
            for (const id of this._settingsChangedIds) this._settings.disconnect(id);
            this._settingsChangedIds = null;
            this._settings = null;
        }

        /**
         * Edit the first accelerator of a shortcut setting, refusing one that
         * another shortcut of this extension already uses.
         */
        _createShortcutRow(key, title) {
            const row = new Adw.ActionRow({title});
            const widget = new ShortcutWidget();
            const stored = () => this._settings.get_strv(key)[0] ?? '';

            widget.connect('notify::keybinding', () => {
                const value = widget.keybinding;
                if (value === stored()) return;
                const duplicate =
                    value !== '' &&
                    this._shortcutKeys.some(
                        other =>
                            other !== key &&
                            this._settings
                                .get_strv(other)
                                .some(binding => acceleratorsEqual(binding, value)),
                    );
                if (duplicate) {
                    widget.set_tooltip_text(
                        _('Another shortcut of this extension already uses these keys'),
                    );
                    widget.keybinding = stored();
                    return;
                }
                widget.set_tooltip_text(null);
                this._settings.set_strv(key, value ? [value] : []);
            });

            const syncFromSettings = () => {
                if (widget.keybinding !== stored()) widget.keybinding = stored();
            };
            this._settingsChangedIds.push(
                this._settings.connect(`changed::${key}`, syncFromSettings),
            );
            syncFromSettings();

            row.add_suffix(widget);
            return row;
        }
    },
);
