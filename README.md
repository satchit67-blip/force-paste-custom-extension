# Allow Copy & Force Paste

A lightweight, free, open-source **Manifest V3** Chrome extension that unblocks copy/paste restrictions and lets you force-paste directly into locked inputs and web code editors—with no paywalls, limits, or tracking.

## Features
- **Instant Per-Domain Toggle:** Click the icon to turn unblocking ON or OFF for the current website immediately (no page refresh needed).
- **One-Shortcut Force Paste (`Alt+Shift+D`):** Pastes clipboard text all at once in under a second—works on standard text fields, rich-text editors, and modern code editors.
- **Right-Click Menu:** Also includes a `Force Paste` option in the browser context menu.
- **Visual Confirmation:** Shows a subtle `✓ Pasted` toast in the bottom-right corner for 2 seconds.
- **Minimal UI:** Clean wine-maroon and white popup with no bloat or extra modes.
- **Privacy First:** Runs 100% locally in your browser. Zero external servers, analytics, or data collection.

## Installation (Load Unpacked)
1. Go to the [Releases](../../releases) page and download the latest `.zip` file.
2. Extract the `.zip` archive to a folder on your computer.
3. Open Chrome and navigate to `chrome://extensions`.
4. Turn on **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the extracted folder (the one containing `manifest.json`).
6. Pin the extension from the toolbar puzzle icon for quick access.

## Usage
1. Open a website where copying or pasting is blocked.
2. Click the extension icon and toggle it **ON** for that domain.
3. Copy any text or code, click into the target field/editor, and press **`Alt+Shift+D`** (or right-click → **Force Paste**).

*Tip: If `Alt+Shift+V` doesn't trigger, check `chrome://extensions/shortcuts` to verify the keybinding isn't conflicting with another app or extension.*

## Tech Stack
- **Manifest V3** (`service_worker`, `scripting`, `activeTab`, `storage`, `contextMenus`, `clipboardRead`)
- **Vanilla JavaScript, HTML, CSS**

## License
Distributed under the MIT License. See `LICENSE` for details.
