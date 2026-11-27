// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {areaFromDrag} from '../shared/brightness.js';

/**
 * Full-stage modal layer for dragging out a screen area. Its owner creates
 * it, receives the result once through `onFinished` and destroys it.
 */
export const AreaSelector = GObject.registerClass(
    class AreaSelector extends St.Widget {
        /**
         * @param {(area: {x, y, width, height}|null) => void} onFinished - Called with the
         *   dragged area, or with null when the selection was cancelled or too small.
         */
        constructor(onFinished) {
            super({
                reactive: true,
                constraints: new Clutter.BindConstraint({
                    source: Main.uiGroup,
                    coordinate: Clutter.BindCoordinate.ALL,
                }),
            });
            this._onFinished = onFinished;
            this._dragStart = null;

            this._band = new St.Widget({
                style_class: 'adjust-window-brightness-band',
                visible: false,
            });
            this.add_child(this._band);

            Main.layoutManager.addTopChrome(this);
            this._grab = Main.pushModal(this, {actionMode: Shell.ActionMode.POPUP});
            this.set_cursor_type(Clutter.CursorType.CROSSHAIR);
        }

        destroy() {
            Main.popModal(this._grab);
            this._grab = null;
            this._onFinished = null;
            super.destroy();
        }

        vfunc_button_press_event(event) {
            const button = event.get_button();
            if (button === Clutter.BUTTON_SECONDARY) this._onFinished(null);
            else if (button === Clutter.BUTTON_PRIMARY && !this._dragStart) {
                this._dragStart = event.get_coords();
                this._updateBand(...this._dragStart);
                this._band.show();
            }
            return Clutter.EVENT_STOP;
        }

        vfunc_motion_event(event) {
            if (this._dragStart) this._updateBand(...event.get_coords());
            return Clutter.EVENT_STOP;
        }

        vfunc_button_release_event(event) {
            if (event.get_button() === Clutter.BUTTON_PRIMARY && this._dragStart)
                this._onFinished(areaFromDrag(...this._dragStart, ...event.get_coords()));
            return Clutter.EVENT_STOP;
        }

        vfunc_key_press_event(event) {
            if (event.get_key_symbol() !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
            this._onFinished(null);
            return Clutter.EVENT_STOP;
        }

        _updateBand(x, y) {
            const [startX, startY] = this._dragStart;
            this._band.set_position(Math.min(startX, x), Math.min(startY, y));
            this._band.set_size(Math.abs(x - startX), Math.abs(y - startY));
        }
    },
);
