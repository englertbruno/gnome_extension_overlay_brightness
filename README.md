<img src="docs/icon/icon.svg" alt="" width="128">

# Adjust Window Brightness

A GNOME Shell extension that dims or brightens a window, a selected screen area
or a whole display, from 10% to 200%. It changes pixel colours in the
compositor, so it works on any screen: it does not use DDC/CI, the backlight or
the display's gamma.

Available in 12 languages (machine-translated; native-speaker review welcome).

![The extension's menu and preferences over three applications and two screen areas at different brightness](docs/screenshots/screenshot.png)

## Install

Requires **GNOME Shell 50 or 51**. Install and enable
[Adjust Window Brightness on GNOME Extensions](https://extensions.gnome.org/extension/11642/adjust-window-brightness/).

## Use

Open the top-bar icon, a window with a sun in its corner:

- **Displays**: one slider per display. With two or more displays, the link
  button in the heading switches to a single **All displays** slider that sets
  every display, and back.
- **Focused Window**: one slider for the application of the focused window.
  Window brightness is remembered per application and applies to every window
  of that application, including its dialogs and menus, now and after a
  restart.
- **Areas**: **Select Area…** lets you drag a rectangle on the screen; it is
  saved at 50%. Each saved area has its own slider and a remove button.
- **Reset All** returns every display, application and area to 100%.
- **Settings** opens the preferences.

Each slider has 100% in the middle. Scrolling over the top-bar icon changes the
focused window's application by one step. Display and area brightness are
restored after login and unlock.

### Shortcuts

| Shortcut | Action |
| --- | --- |
| <kbd>Super</kbd>+<kbd>Alt</kbd>+<kbd>Page Up</kbd> | Brighter focused window's application |
| <kbd>Super</kbd>+<kbd>Alt</kbd>+<kbd>Page Down</kbd> | Dimmer focused window's application |
| <kbd>Super</kbd>+<kbd>Alt</kbd>+<kbd>B</kbd> | Select an area; <kbd>Esc</kbd> or a right click cancels |

The preferences change the shortcuts and the step size (5% by default), and list
the remembered applications so you can forget them.

## Limitations

- The mouse pointer is not adjusted.
- Screenshots and screencasts include the adjustment.
- While any adjustment is active, fullscreen applications are composited
  instead of being shown directly (direct scanout is off), which can cost some
  performance in games and video.
- The lock screen is shown at normal brightness.
- Window brightness is set per application, not per window.
- Above 100%, colours are multiplied and clip: bright pixels turn white.

## License

Licensed under [GPL-2.0-or-later](LICENSE).

## Support

- [Patreon](https://www.patreon.com/BrunoEnglert)
- [Buy Me a Coffee](https://www.buymeacoffee.com/brunoenglert)
