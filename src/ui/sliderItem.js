// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';

import {
    formatPercent,
    NEUTRAL_PERCENT,
    percentToSlider,
    sliderToPercent,
} from '../shared/brightness.js';

/**
 * Menu row with a title, the current percentage and a slider whose middle
 * is 100%. It reports user changes only; setPercent() never calls back.
 */
export const BrightnessSliderItem = GObject.registerClass(
    class BrightnessSliderItem extends PopupMenu.PopupBaseMenuItem {
        /**
         * @param {object} params - Row options.
         * @param {string} params.title
         * @param {string} [params.titleStyleClass] - Such as the display chip's.
         * @param {string} [params.accessibleName] - The slider's name for screen readers.
         * @param {number} params.percent
         * @param {(percent: number) => void} params.onChange - Called when the user moves the slider.
         */
        constructor({title, titleStyleClass = '', accessibleName = title, percent, onChange}) {
            super({activate: false, can_focus: false});
            this.add_style_class_name('adjust-window-brightness-slider-item');
            this._onChange = onChange;
            // The percentage shown, so slider moves within it are not reported.
            this._percent = percent;

            const content = new St.BoxLayout({
                orientation: Clutter.Orientation.VERTICAL,
                x_expand: true,
            });
            this.header = new St.BoxLayout({style_class: 'adjust-window-brightness-slider-header'});
            this._titleLabel = new St.Label({
                text: title,
                style_class: titleStyleClass,
                // Expand to push the percentage right, but hug the text so a
                // title background does not stretch across the row.
                x_expand: true,
                x_align: Clutter.ActorAlign.START,
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._percentLabel = new St.Label({
                text: formatPercent(percent, _),
                style_class: 'adjust-window-brightness-percent',
                y_align: Clutter.ActorAlign.CENTER,
            });
            this.header.add_child(this._titleLabel);
            this.header.add_child(this._percentLabel);
            content.add_child(this.header);

            this.slider = new Slider.Slider(percentToSlider(percent));
            this.slider.addMark(percentToSlider(NEUTRAL_PERCENT));
            this.slider.accessible_name = accessibleName;
            this.slider.connect('notify::value', () => {
                const changed = sliderToPercent(this.slider.value);
                if (changed === this._percent) return;
                this._showPercent(changed);
                this._onChange(changed);
            });
            content.add_child(this.slider);
            this.add_child(content);
        }

        setTitle(title) {
            this._titleLabel.text = title;
            this.slider.accessible_name = title;
        }

        setPercent(percent) {
            if (percent === this._percent) return;
            this._showPercent(percent);
            this.slider.value = percentToSlider(percent);
        }

        /** Allow or prevent changes; an insensitive row is dimmed and skipped by keyboard focus. */
        setSliderSensitive(sensitive) {
            this.slider.reactive = sensitive;
            this.slider.can_focus = sensitive;
            if (sensitive) this.remove_style_pseudo_class('insensitive');
            else this.add_style_pseudo_class('insensitive');
        }

        _showPercent(percent) {
            this._percent = percent;
            this._percentLabel.text = formatPercent(percent, _);
        }
    },
);
