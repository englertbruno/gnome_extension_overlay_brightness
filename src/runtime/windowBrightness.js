// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';

import * as Config from 'resource:///org/gnome/shell/misc/config.js';

import {NEUTRAL_PERCENT, WM_CLASS_PREFIX} from '../shared/brightness.js';
import {readLevels, SettingsKey} from '../shared/settings.js';

const [SHELL_MAJOR] = Config.PACKAGE_VERSION.split('.');

const WINDOW_EFFECT_NAME = 'adjust-window-brightness';

// Colours are premultiplied, so a brightened colour is clamped to its alpha.
const FRAGMENT_DECLARATIONS = 'uniform float factor;\n';
const FRAGMENT_CODE =
    'cogl_color_out.rgb = min(cogl_color_out.rgb * factor, vec3(cogl_color_out.a));\n';

/** Multiplies the colour of a window actor, and of its clones, by a factor. */
let WindowBrightnessEffect;
// Shell 51 removed Shell.GLSLEffect, and Clutter.ShaderEffect has vfunc_get_static_snippet()
// only from Mutter 51, so each supported Shell version, matched exactly, has its own class.
if (SHELL_MAJOR === '50') {
    WindowBrightnessEffect = GObject.registerClass(
        class WindowBrightnessEffect extends Shell.GLSLEffect {
            constructor(percent) {
                super({name: WINDOW_EFFECT_NAME});
                this._factorLocation = this.get_uniform_location('factor');
                this.setPercent(percent);
            }

            vfunc_build_pipeline() {
                this.add_glsl_snippet(
                    Cogl.SnippetHook.FRAGMENT,
                    FRAGMENT_DECLARATIONS,
                    FRAGMENT_CODE,
                    false,
                );
            }

            setPercent(percent) {
                this.set_uniform_float(this._factorLocation, 1, [percent / 100]);
                this.queue_repaint();
            }
        },
    );
} else if (SHELL_MAJOR === '51') {
    WindowBrightnessEffect = GObject.registerClass(
        class WindowBrightnessEffect extends Clutter.ShaderEffect {
            constructor(percent) {
                super({name: WINDOW_EFFECT_NAME});
                this.setPercent(percent);
            }

            vfunc_get_static_snippet() {
                return Cogl.Snippet.new(
                    Cogl.SnippetHook.FRAGMENT,
                    FRAGMENT_DECLARATIONS,
                    FRAGMENT_CODE,
                );
            }

            // set_uniform_float() queues a repaint while the effect is attached.
            setPercent(percent) {
                this.set_uniform_float('factor', 1, [percent / 100]);
            }
        },
    );
}

/**
 * Identify the application whose brightness a window follows: its desktop
 * file ID, or its WM class when no desktop file matches.
 *
 * @param {Meta.Window} window - Any window, including dialogs and popups.
 * @returns {{key: string, name: string}|null} Null when the window has neither.
 */
export function windowApp(window) {
    const app = Shell.WindowTracker.get_default().get_window_app(window);
    if (app && !app.is_window_backed()) return {key: app.get_id(), name: app.get_name()};
    const wmClass = window.get_wm_class();
    return wmClass ? {key: `${WM_CLASS_PREFIX}${wmClass}`, name: wmClass} : null;
}

/**
 * Keeps one WindowBrightnessEffect on every window actor whose application
 * has a saved level other than 100% in `app-brightness`.
 */
export class WindowBrightness {
    constructor(settings) {
        this._settings = settings;
        this._tracker = Shell.WindowTracker.get_default();
        // Direct scanout of a fullscreen window would skip the effect.
        this._unredirectDisabled = false;

        this._settingsChangedId = settings.connect(`changed::${SettingsKey.APPS}`, () =>
            this._syncEffects(),
        );
        this._windowCreatedId = global.display.connect('window-created', () => this._syncEffects());
        // Wayland windows get their app ID after window-created.
        this._trackedWindowsId = this._tracker.connect('tracked-windows-changed', () =>
            this._syncEffects(),
        );
        this._syncEffects();
    }

    destroy() {
        this._settings.disconnect(this._settingsChangedId);
        global.display.disconnect(this._windowCreatedId);
        this._tracker.disconnect(this._trackedWindowsId);
        for (const actor of global.get_window_actors())
            actor.remove_effect_by_name(WINDOW_EFFECT_NAME);
        if (this._unredirectDisabled) global.compositor.enable_unredirect();
        this._unredirectDisabled = false;
        this._tracker = null;
        this._settings = null;
    }

    _syncEffects() {
        const levels = readLevels(this._settings, SettingsKey.APPS);
        let adjusted = false;
        for (const actor of global.get_window_actors()) {
            const app = windowApp(actor.meta_window);
            const percent = app ? (levels[app.key] ?? NEUTRAL_PERCENT) : NEUTRAL_PERCENT;
            const effect = actor.get_effect(WINDOW_EFFECT_NAME);
            if (percent === NEUTRAL_PERCENT) {
                if (effect) actor.remove_effect(effect);
                continue;
            }
            adjusted = true;
            if (effect) effect.setPercent(percent);
            else actor.add_effect(new WindowBrightnessEffect(percent));
        }

        if (adjusted && !this._unredirectDisabled) global.compositor.disable_unredirect();
        if (!adjusted && this._unredirectDisabled) global.compositor.enable_unredirect();
        this._unredirectDisabled = adjusted;
    }
}
