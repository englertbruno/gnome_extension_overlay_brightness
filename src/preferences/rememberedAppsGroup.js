// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import GioUnix from 'gi://GioUnix';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {formatPercent, NEUTRAL_PERCENT, WM_CLASS_PREFIX} from '../shared/brightness.js';
import {readLevels, SettingsKey, writeLevel} from '../shared/settings.js';

/** Name of an `app-brightness` key: the desktop file's name, or the WM class. */
function appName(key) {
    if (key.startsWith(WM_CLASS_PREFIX)) return key.slice(WM_CLASS_PREFIX.length);
    return GioUnix.DesktopAppInfo.new(key)?.get_name() ?? key;
}

/** Lists the applications with a remembered level, each with a button to forget it. */
export const RememberedAppsGroup = GObject.registerClass(
    class RememberedAppsGroup extends Adw.PreferencesGroup {
        constructor(settings) {
            super({
                title: _('Remembered Applications'),
                description: _(
                    'Adjusting a focused window sets the brightness of every window of its application',
                ),
            });
            this._settings = settings;
            this._rows = [];
            this._settingsChangedId = settings.connect(`changed::${SettingsKey.APPS}`, () =>
                this._rebuildRows(),
            );
            this._rebuildRows();
        }

        /** Disconnect from settings once the window closes. */
        release() {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = 0;
            this._settings = null;
        }

        _rebuildRows() {
            for (const row of this._rows) this.remove(row);
            const levels = readLevels(this._settings, SettingsKey.APPS);
            const entries = Object.entries(levels)
                .map(([key, percent]) => ({key, percent, name: appName(key)}))
                .sort((first, second) => first.name.localeCompare(second.name));
            this._rows = entries.map(entry => this._createRow(entry));
            if (this._rows.length === 0)
                this._rows.push(new Adw.ActionRow({title: _('No application has been adjusted')}));
            for (const row of this._rows) this.add(row);
        }

        _createRow({key, percent, name}) {
            const row = new Adw.ActionRow({title: name, subtitle: key});
            row.add_suffix(new Gtk.Label({label: formatPercent(percent, _)}));
            const forgetButton = new Gtk.Button({
                icon_name: 'edit-delete-symbolic',
                valign: Gtk.Align.CENTER,
                /* Translators: tooltip of the button that removes an application's
                   remembered brightness. */
                tooltip_text: _('Forget'),
                css_classes: ['flat'],
            });
            forgetButton.update_property(
                [Gtk.AccessibleProperty.LABEL],
                /* Translators: screen-reader name of the button that removes an application's
                   remembered brightness. %s is the application's name, such as “Text Editor”. */
                [_('Forget %s').format(name)],
            );
            forgetButton.connect('clicked', () =>
                writeLevel(this._settings, SettingsKey.APPS, key, NEUTRAL_PERCENT),
            );
            row.add_suffix(forgetButton);
            return row;
        }
    },
);
