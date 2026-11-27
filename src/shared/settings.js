// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import GLib from 'gi://GLib';

import {clampPercent, NEUTRAL_PERCENT} from './brightness.js';

export const SettingsKey = Object.freeze({
    DISPLAYS: 'display-brightness',
    LINK_DISPLAYS: 'link-displays',
    APPS: 'app-brightness',
    AREAS: 'areas',
    STEP: 'step',
    BRIGHTER: 'brighter-focused-window',
    DIMMER: 'dimmer-focused-window',
    SELECT_AREA: 'select-area',
});

/**
 * Read a level map (`display-brightness` or `app-brightness`). Values are
 * clamped because the schema cannot range-check dictionary values.
 *
 * @returns {Object<string, number>} Key to percentage.
 */
export function readLevels(settings, key) {
    const levels = settings.get_value(key).deepUnpack();
    for (const id of Object.keys(levels)) levels[id] = clampPercent(levels[id]);
    return levels;
}

/** Save one level for several ids in a single write; 100% removes their entries. */
export function writeLevels(settings, key, ids, percent) {
    const levels = readLevels(settings, key);
    for (const id of ids) {
        delete levels[id];
        if (percent !== NEUTRAL_PERCENT) levels[id] = percent;
    }
    settings.set_value(key, new GLib.Variant('a{si}', levels));
}

/** Save one level; 100% removes the entry. */
export function writeLevel(settings, key, id, percent) {
    writeLevels(settings, key, [id], percent);
}

/**
 * A saved area in stage coordinates, and its brightness in percent.
 *
 * @typedef {{x: number, y: number, width: number, height: number, percent: number}} Area
 */

/** @returns {Area[]} Saved areas in their saved order. */
export function readAreas(settings) {
    return settings
        .get_value(SettingsKey.AREAS)
        .deepUnpack()
        .map(([x, y, width, height, percent]) => ({
            x,
            y,
            width,
            height,
            percent: clampPercent(percent),
        }));
}

/** @param {Area[]} areas - Areas to save, replacing the saved list. */
export function writeAreas(settings, areas) {
    const tuples = areas.map(({x, y, width, height, percent}) => [x, y, width, height, percent]);
    settings.set_value(SettingsKey.AREAS, new GLib.Variant('a(iiiii)', tuples));
}

/** Return every display, application and area to normal brightness. */
export function resetBrightness(settings) {
    settings.reset(SettingsKey.DISPLAYS);
    settings.reset(SettingsKey.APPS);
    settings.reset(SettingsKey.AREAS);
}
