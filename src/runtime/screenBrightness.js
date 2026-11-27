// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {monitorKey, NEUTRAL_PERCENT} from '../shared/brightness.js';
import {readAreas, readLevels, SettingsKey} from '../shared/settings.js';

// Colour becomes 2·src·dst and alpha stays dst. With half the factor as the
// source colour, one pipeline both dims and brightens; the framebuffer clamps
// brightened colours at white.
const MULTIPLY_BLEND =
    'RGB = ADD(SRC_COLOR * (DST_COLOR[RGB]), DST_COLOR * (SRC_COLOR[RGB])) A = ADD(0, DST_COLOR)';

/**
 * Multiplies what is already drawn below its allocation. It paints no
 * texture, so no offscreen pass is needed and nothing outside it changes.
 */
const BrightnessOverlay = GObject.registerClass(
    class BrightnessOverlay extends Clutter.Actor {
        constructor() {
            super({reactive: false});
            const context = global.stage.context.get_backend().get_cogl_context();
            this._pipeline = Cogl.Pipeline.new(context);
            this._pipeline.set_blend(MULTIPLY_BLEND);
        }

        /** @param {{x, y, width, height, percent}} rect - Stage rectangle and level. */
        update({x, y, width, height, percent}) {
            this.set_position(x, y);
            this.set_size(width, height);
            const half = Math.round((percent / 100 / 2) * 255);
            this._pipeline.set_color(
                new Cogl.Color({red: half, green: half, blue: half, alpha: 255}),
            );
            this.queue_redraw();
        }

        vfunc_paint_node(node, _paintContext) {
            const pipelineNode = new Clutter.PipelineNode(this._pipeline);
            node.add_child(pipelineNode);
            const box = new Clutter.ActorBox();
            box.set_size(this.width, this.height);
            pipelineNode.add_rectangle(box);
        }
    },
);

/**
 * Logical monitors in index order, each keyed and described by its first
 * physical monitor. `index` matches `Main.layoutManager.monitors`. `vendor`
 * is the EDID manufacturer code; it and `product` are null without an EDID.
 *
 * @returns {{index: number, key: string, builtin: boolean, vendor: string|null, product: string|null, connector: string}[]}
 */
export function listDisplays() {
    return global.backend
        .get_monitor_manager()
        .get_logical_monitors()
        .map(logicalMonitor => {
            const [monitor] = logicalMonitor.get_monitors();
            const vendor = monitor.get_vendor();
            const product = monitor.get_product();
            const connector = monitor.get_connector();
            return {
                index: logicalMonitor.get_number(),
                key: monitorKey({vendor, product, serial: monitor.get_serial(), connector}),
                builtin: monitor.is_builtin(),
                vendor,
                product,
                connector,
            };
        })
        .sort((first, second) => first.index - second.index);
}

/**
 * Keeps one overlay over every display and saved area whose level is not
 * 100%, in a layer that stays above everything else Shell draws.
 */
export class ScreenBrightness {
    constructor(settings) {
        this._settings = settings;
        // Direct scanout of a fullscreen window would skip the overlays.
        this._unredirectDisabled = false;
        this._raiseLaterId = 0;

        this._layer = new Clutter.Actor({name: 'adjust-window-brightness-overlays'});
        Main.layoutManager.addTopChrome(this._layer);
        // Shell raises menus and dialogs to the top of uiGroup when it shows
        // them; raise the layer back before the next frame is drawn.
        this._lastChildId = Main.uiGroup.connect('notify::last-child', () => this._queueRaise());
        this._monitorsChangedId = Main.layoutManager.connect('monitors-changed', () =>
            this._syncOverlays(),
        );
        this._settingsChangedIds = [SettingsKey.DISPLAYS, SettingsKey.AREAS].map(key =>
            settings.connect(`changed::${key}`, () => this._syncOverlays()),
        );
        this._syncOverlays();
    }

    destroy() {
        if (this._raiseLaterId) global.compositor.get_laters().remove(this._raiseLaterId);
        this._raiseLaterId = 0;
        for (const id of this._settingsChangedIds) this._settings.disconnect(id);
        this._settingsChangedIds = null;
        Main.layoutManager.disconnect(this._monitorsChangedId);
        Main.uiGroup.disconnect(this._lastChildId);
        this._layer.destroy();
        this._layer = null;
        if (this._unredirectDisabled) global.compositor.enable_unredirect();
        this._unredirectDisabled = false;
        this._settings = null;
    }

    _queueRaise() {
        const laters = global.compositor.get_laters();
        if (this._raiseLaterId) laters.remove(this._raiseLaterId);
        this._raiseLaterId = laters.add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._raiseLaterId = 0;
            if (Main.uiGroup.get_last_child() !== this._layer)
                Main.uiGroup.set_child_above_sibling(this._layer, null);
            return GLib.SOURCE_REMOVE;
        });
    }

    _syncOverlays() {
        const displayLevels = readLevels(this._settings, SettingsKey.DISPLAYS);
        const rects = [];
        for (const {index, key} of listDisplays()) {
            const percent = displayLevels[key] ?? NEUTRAL_PERCENT;
            const {x, y, width, height} = Main.layoutManager.monitors[index];
            if (percent !== NEUTRAL_PERCENT) rects.push({x, y, width, height, percent});
        }
        for (const area of readAreas(this._settings))
            if (area.percent !== NEUTRAL_PERCENT) rects.push(area);

        // Overlays are interchangeable, so existing ones are reused in order.
        const overlays = this._layer.get_children();
        rects.forEach((rect, index) => {
            let overlay = overlays[index];
            if (!overlay) {
                overlay = new BrightnessOverlay();
                this._layer.add_child(overlay);
            }
            overlay.update(rect);
        });
        for (const overlay of overlays.slice(rects.length)) overlay.destroy();

        const adjusted = rects.length > 0;
        if (adjusted && !this._unredirectDisabled) global.compositor.disable_unredirect();
        if (!adjusted && this._unredirectDisabled) global.compositor.enable_unredirect();
        this._unredirectDisabled = adjusted;
    }
}
