// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

/**
 * Brands for common EDID manufacturer codes (PNP IDs). Codes not listed here
 * are shown as reported, so the table only needs the vendors users recognize
 * poorly by code, such as `GSM` for LG.
 */
const BRANDS = new Map([
    ['ACI', 'ASUS'],
    ['ACR', 'Acer'],
    ['AOC', 'AOC'],
    ['APP', 'Apple'],
    ['AUS', 'ASUS'],
    ['BNQ', 'BenQ'],
    ['DEL', 'Dell'],
    ['ENC', 'EIZO'],
    ['GBT', 'Gigabyte'],
    ['GSM', 'LG'],
    ['HPN', 'HP'],
    ['HWP', 'HP'],
    ['IVM', 'iiyama'],
    ['LEN', 'Lenovo'],
    ['MSI', 'MSI'],
    ['NEC', 'NEC'],
    ['PHL', 'Philips'],
    ['SAM', 'Samsung'],
    ['SNY', 'Sony'],
    ['VSC', 'ViewSonic'],
]);

/**
 * Name a display for the menu and for screen readers.
 *
 * @param {{builtin: boolean, vendor: string|null, product: string|null, connector: string}} display
 *     The display; `vendor` is its EDID manufacturer code, such as `DEL`.
 * @param {(text: string) => string} _ - The caller's gettext.
 * @returns {{label: string, accessibleLabel: string}} Such as `Dell · DP-1`, and
 *     `DELL U2720Q (DP-1)` for screen readers.
 */
export function displayLabels({builtin, vendor, product, connector: location}, _) {
    if (builtin) {
        /* Translators: menu title of the built-in display, such as a laptop's screen. */
        const name = _('Built-in display');
        return {label: name, accessibleLabel: name};
    }

    const brand = vendor ? (BRANDS.get(vendor) ?? vendor) : null;
    const model = product?.replace(/\s+/g, ' ') ?? brand;
    let label = location;
    let accessibleLabel = location;
    if (brand) {
        /* Translators: two texts joined by a middle dot: a display's brand and connector in
           the menu, such as “Dell · DP-1”, and an application and its brightness in the
           on-screen display after a shortcut, such as “Firefox · 90%”. */
        label = _('%1$s · %2$s').format(brand, location);
    }
    if (model) {
        /* Translators: name of a display's slider for screen readers: its model, then its
           connector, such as “DELL U2720Q (DP-1)”. */
        accessibleLabel = _('%1$s (%2$s)').format(model, location);
    }
    return {label, accessibleLabel};
}
