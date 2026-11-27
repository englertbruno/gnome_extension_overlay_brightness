// SPDX-FileCopyrightText: 2026 Bruno Englert
// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';

import {
    ExtensionPreferences,
    gettext as _,
} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {AdjustmentGroup} from './preferences/adjustmentGroup.js';
import {RememberedAppsGroup} from './preferences/rememberedAppsGroup.js';
import {ShortcutsGroup} from './preferences/shortcutsGroup.js';

// Narrowest panes, in sp so that they grow with the text size; a window
// narrower than both together shows one pane at a time.
const MIN_SIDEBAR_WIDTH = 235;
const MIN_CONTENT_WIDTH = 405;
const DEFAULT_WIDTH = 890;
const DEFAULT_HEIGHT = 600;

/** Add a section to the stack, and so to the sidebar: a page with one group. */
function addSection(stack, title, iconName, group) {
    const page = new Adw.PreferencesPage();
    page.add(group);
    stack.add_titled_with_icon(page, null, title, iconName);
}

/**
 * Builds a sidebar that lists the sections beside the selected one, and the
 * breakpoint that folds them into one pane in a narrow window.
 *
 * @param {Adw.PreferencesWindow} window - Window that shows the panes.
 * @param {Adw.ViewStack} stack - The sections, one titled page each.
 * @param {string} sidebarTitle - Title above the list of sections.
 * @returns {{splitView: Adw.NavigationSplitView, breakpoint: Adw.Breakpoint}} The panes and their breakpoint.
 */
function buildSplitView(window, stack, sidebarTitle) {
    const sidebar = new Adw.ViewSwitcherSidebar({stack});
    const sidebarView = new Adw.ToolbarView({content: sidebar});
    sidebarView.add_top_bar(new Adw.HeaderBar());

    const contentView = new Adw.ToolbarView({content: stack});
    contentView.add_top_bar(new Adw.HeaderBar());
    const contentPage = new Adw.NavigationPage({child: contentView});

    const splitView = new Adw.NavigationSplitView({
        sidebar: new Adw.NavigationPage({
            title: sidebarTitle,
            child: sidebarView,
        }),
        content: contentPage,
        min_sidebar_width: MIN_SIDEBAR_WIDTH,
    });

    const syncContentTitle = () => {
        contentPage.title = stack.get_page(stack.visible_child).title;
    };
    const visibleChildId = stack.connect('notify::visible-child', syncContentTitle);
    syncContentTitle();
    const activatedId = sidebar.connect('activated', () => {
        splitView.show_content = true;
    });
    let closeRequestId = window.connect('close-request', () => {
        window.disconnect(closeRequestId);
        closeRequestId = 0;
        stack.disconnect(visibleChildId);
        sidebar.disconnect(activatedId);
        return false;
    });

    const breakpoint = new Adw.Breakpoint({
        condition: Adw.BreakpointCondition.new_length(
            Adw.BreakpointConditionLengthType.MAX_WIDTH,
            MIN_SIDEBAR_WIDTH + MIN_CONTENT_WIDTH,
            Adw.LengthUnit.SP,
        ),
    });
    breakpoint.add_setter(splitView, 'collapsed', true);
    breakpoint.add_setter(sidebar, 'mode', Adw.SidebarMode.PAGE);

    return {splitView, breakpoint};
}

/**
 * Shows `content` instead of the window's pages. Shell's preferences dialog
 * requires a visible page, so an empty one stays behind the content.
 */
function replaceWindowContent(window, content) {
    window.add(new Adw.PreferencesPage());
    window.set_content(content);
}

export default class AdjustWindowBrightnessPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const adjustmentGroup = new AdjustmentGroup(settings);
        const shortcutsGroup = new ShortcutsGroup(settings);
        const appsGroup = new RememberedAppsGroup(settings);
        let closeRequestId = window.connect('close-request', () => {
            window.disconnect(closeRequestId);
            closeRequestId = 0;
            adjustmentGroup.release();
            shortcutsGroup.release();
            appsGroup.release();
            return false;
        });

        const stack = new Adw.ViewStack();
        addSection(stack, _('General'), 'display-brightness-symbolic', adjustmentGroup);
        addSection(stack, _('Shortcuts'), 'input-keyboard-symbolic', shortcutsGroup);
        addSection(stack, _('Applications'), 'view-app-grid-symbolic', appsGroup);
        const {splitView, breakpoint} = buildSplitView(window, stack, this.metadata.name);

        window.set_default_size(DEFAULT_WIDTH, DEFAULT_HEIGHT);
        window.add_breakpoint(breakpoint);
        replaceWindowContent(window, splitView);
    }
}
