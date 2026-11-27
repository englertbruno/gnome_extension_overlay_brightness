// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

// Brightness levels are whole percentages; 100 leaves pixels unchanged.
const MIN_PERCENT = 10;
export const MAX_PERCENT = 200;
export const NEUTRAL_PERCENT = 100;
export const NEW_AREA_PERCENT = 50;
const MIN_AREA_SIZE = 16;

/** App keys for windows without a desktop file start with this prefix. */
export const WM_CLASS_PREFIX = 'wm-class:';

/** Round to a whole percentage within the supported range. */
export function clampPercent(percent) {
    return Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, Math.round(percent)));
}

/** Map a percentage to a slider position; 100% sits in the middle. */
export function percentToSlider(percent) {
    if (percent <= NEUTRAL_PERCENT)
        return ((percent - MIN_PERCENT) / (NEUTRAL_PERCENT - MIN_PERCENT)) * 0.5;
    return 0.5 + ((percent - NEUTRAL_PERCENT) / (MAX_PERCENT - NEUTRAL_PERCENT)) * 0.5;
}

/** Map a slider position from 0 to 1 back to a whole percentage. */
export function sliderToPercent(value) {
    if (value <= 0.5)
        return Math.round(MIN_PERCENT + (value / 0.5) * (NEUTRAL_PERCENT - MIN_PERCENT));
    return Math.round(NEUTRAL_PERCENT + ((value - 0.5) / 0.5) * (MAX_PERCENT - NEUTRAL_PERCENT));
}

/**
 * @param {number} percent - Whole percentage.
 * @param {(text: string) => string} _ - The caller's gettext.
 */
export function formatPercent(percent, _) {
    /* Translators: a brightness level, such as 55%. %d is the number, %% the percent sign. */
    return _('%d%%').format(percent);
}

/**
 * The level one slider shows for several displays: the level they share, or
 * the rounded mean while they differ. A display without an entry is at 100%.
 *
 * @param {Object<string, number>} levels - Display key to percentage.
 * @param {string[]} keys - Keys of the displays the slider sets.
 */
export function sharedPercent(levels, keys) {
    const sum = keys.reduce((total, key) => total + (levels[key] ?? NEUTRAL_PERCENT), 0);
    return Math.round(sum / keys.length);
}

/**
 * Normalize a drag from one corner to the opposite one into a rectangle in
 * whole pixels, or null when either side is shorter than MIN_AREA_SIZE.
 */
export function areaFromDrag(startX, startY, endX, endY) {
    const x = Math.round(Math.min(startX, endX));
    const y = Math.round(Math.min(startY, endY));
    const width = Math.round(Math.max(startX, endX)) - x;
    const height = Math.round(Math.max(startY, endY)) - y;
    if (width < MIN_AREA_SIZE || height < MIN_AREA_SIZE) return null;
    return {x, y, width, height};
}

/**
 * @param {number} index - Position of the area in the saved list, from 0.
 * @param {{width: number, height: number}} area - Size of the area in pixels.
 * @param {(text: string) => string} _ - The caller's gettext.
 */
export function formatArea(index, {width, height}, _) {
    /* Translators: menu title of a saved screen area: its number, then its width × height
       in pixels, such as “Area 1 · 640×480”. */
    return _('Area %1$d · %2$d×%3$d').format(index + 1, width, height);
}

/**
 * Settings key of a display: vendor, product and serial, plus the connector
 * when the display reports no serial.
 */
export function monitorKey({vendor, product, serial, connector}) {
    const key = `${vendor}:${product}:${serial}`;
    return serial ? key : `${key}:${connector}`;
}
