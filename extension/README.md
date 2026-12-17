# Allow Copy & Force Paste

A free, open-source Manifest V3 Chrome extension with zero paywalls, zero limits, and zero tracking.

## Folder Structure

```text
extension/
├── manifest.json       # Manifest V3 config (storage, activeTab, scripting, contextMenus, clipboardRead, sidePanel)
├── background.js       # Service worker: per-domain storage, ON badge, Force Paste (Alt+Shift+D), Screen Assistant (Alt+5)
├── content.js          # Isolated world: CSS override, capture unblockers, clipboard bridge, 2s toast
├── monaco-bridge.js    # MAIN world: automatic 3-tier Force Paste (editor API, hidden textarea, native inputs)
├── allow-copy.css      # Overrides user-select: none when active on a domain
├── popup.html          # Minimal wine & white popup UI
├── popup.css           # Popup styles
├── popup.js            # Domain toggle and Force Paste button handlers
├── sidepanel.html      # Wine & white Screen Assistant side panel UI
├── sidepanel.css       # Side panel styles
├── sidepanel.js        # Screen capture preview, multi-turn chat, Force Paste reply actions
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

## Installation (GitHub Releases / Load Unpacked)

1. Download and extract the latest `.zip` from **GitHub Releases** (or clone this repository).
2. Open Chrome and navigate to `chrome://extensions`.
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `extension/` folder containing `manifest.json`.

## Usage

- **Unblock Copy & Right-Click:** Click the extension icon on any website and press **Allow Copy** to switch it **ON**. It activates immediately without reloading and remembers the domain in `chrome.storage.local`.
- **Force Paste (`Alt+Shift+D`):** Copy text from anywhere, click inside any blocked input field or code editor, and press `Alt+Shift+D` (or right-click → **Force Paste**, or click **Force Paste** in the popup). A brief `✓ Pasted` confirmation toast appears in the bottom-right corner for 2 seconds.
- **Instant Screen Assistant (`Alt+5`):** Press `Alt+5` (or right-click → **Ask Screen Assistant**) to capture the visible tab and open the AI side panel chatbot. Enter your Gemini API key once under **Settings** (saved locally in `chrome.storage.local` and sent only to Google's Gemini API). Replies include one-click **Copy** and **Force Paste** buttons.
