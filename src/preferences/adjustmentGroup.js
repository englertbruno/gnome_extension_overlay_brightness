// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {SettingsKey} from '../shared/settings.js';

/** The step size of shortcuts and scrolling. */
export const AdjustmentGroup = GObject.registerClass(
    class AdjustmentGroup extends Adw.PreferencesGroup {
        constructor(settings) {
            /* Translators: heading of the preferences group with the step size. */
            super({title: _('Adjustment')});
            this._stepRow = new Adw.SpinRow({
                /* Translators: how many percentage points one shortcut press or scroll changes
                   the brightness. */
                title: _('Step'),
                subtitle: _('Percentage points per shortcut press or scroll over the top-bar icon'),
                adjustment: new Gtk.Adjustment({lower: 1, upper: 50, step_increment: 1}),
            });
            settings.bind(SettingsKey.STEP, this._stepRow, 'value', Gio.SettingsBindFlags.DEFAULT);
            this.add(this._stepRow);
        }

        /** Unbind from settings once the window closes. */
        release() {
            Gio.Settings.unbind(this._stepRow, 'value');
            this._stepRow = null;
        }
    },
);
