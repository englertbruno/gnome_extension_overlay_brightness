// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import {Extension, gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ScreenBrightness} from './runtime/screenBrightness.js';
import {windowApp, WindowBrightness} from './runtime/windowBrightness.js';
import {
    clampPercent,
    formatPercent,
    MAX_PERCENT,
    NEUTRAL_PERCENT,
    NEW_AREA_PERCENT,
} from './shared/brightness.js';
import {readAreas, readLevels, SettingsKey, writeAreas, writeLevel} from './shared/settings.js';
import {AreaSelector} from './ui/areaSelector.js';
import {BrightnessIndicator} from './ui/indicator.js';

const SHORTCUT_MODES = Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW;

export default class AdjustWindowBrightnessExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._windowBrightness = new WindowBrightness(this._settings);
        this._screenBrightness = new ScreenBrightness(this._settings);
        this._areaSelector = null;
        this._indicator = new BrightnessIndicator({
            settings: this._settings,
            icon: Gio.FileIcon.new(
                this.dir.resolve_relative_path('ui/window-brightness-symbolic.svg'),
            ),
            linkIcon: Gio.FileIcon.new(this.dir.resolve_relative_path('ui/link-symbolic.svg')),
            unlinkIcon: Gio.FileIcon.new(this.dir.resolve_relative_path('ui/unlink-symbolic.svg')),
            onSelectArea: () => this._selectArea(),
            onStep: direction => this._stepFocusedWindow(direction),
            onOpenPreferences: () => this.openPreferences(),
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        Main.wm.addKeybinding(
            SettingsKey.BRIGHTER,
            this._settings,
            Meta.KeyBindingFlags.NONE,
            SHORTCUT_MODES,
            () => this._stepFocusedWindow(1),
        );
        Main.wm.addKeybinding(
            SettingsKey.DIMMER,
            this._settings,
            Meta.KeyBindingFlags.NONE,
            SHORTCUT_MODES,
            () => this._stepFocusedWindow(-1),
        );
        Main.wm.addKeybinding(
            SettingsKey.SELECT_AREA,
            this._settings,
            Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            SHORTCUT_MODES,
            () => this._selectArea(),
        );
    }

    disable() {
        Main.wm.removeKeybinding(SettingsKey.SELECT_AREA);
        Main.wm.removeKeybinding(SettingsKey.DIMMER);
        Main.wm.removeKeybinding(SettingsKey.BRIGHTER);
        if (this._areaSelector) this._areaSelector.destroy();
        this._areaSelector = null;
        this._indicator.destroy();
        this._indicator = null;
        this._screenBrightness.destroy();
        this._screenBrightness = null;
        this._windowBrightness.destroy();
        this._windowBrightness = null;
        this._settings = null;
    }

    _selectArea() {
        this._areaSelector = new AreaSelector(area => {
            this._areaSelector.destroy();
            this._areaSelector = null;
            if (area) {
                const areas = [...readAreas(this._settings), {...area, percent: NEW_AREA_PERCENT}];
                writeAreas(this._settings, areas);
            }
        });
    }

    /** Change the focused window's application by one step and show the level. */
    _stepFocusedWindow(direction) {
        const window = global.display.focus_window;
        const app = window ? windowApp(window) : null;
        if (!app) return;
        const current = readLevels(this._settings, SettingsKey.APPS)[app.key] ?? NEUTRAL_PERCENT;
        const percent = clampPercent(
            current + direction * this._settings.get_int(SettingsKey.STEP),
        );
        writeLevel(this._settings, SettingsKey.APPS, app.key, percent);
        Main.osdWindowManager.showOne(
            window.get_monitor(),
            Gio.ThemedIcon.new('display-brightness-symbolic'),
            /* Translators: two texts joined by a middle dot: a display's brand and connector in
               the menu, such as “Dell · DP-1”, and an application and its brightness in the
               on-screen display after a shortcut, such as “Firefox · 90%”. */
            _('%1$s · %2$s').format(app.name, formatPercent(percent, _)),
            percent / NEUTRAL_PERCENT,
            MAX_PERCENT / NEUTRAL_PERCENT,
        );
    }
}
