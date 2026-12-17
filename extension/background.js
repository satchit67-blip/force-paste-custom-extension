const STORAGE_KEY_DOMAINS = 'enabledDomains';
const STORAGE_KEY_CAPTURE = 'latestScreenCapture';

function extractHostname(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.hostname;
  } catch {
    return null;
  }
}

async function getEnabledDomains() {
  const data = await chrome.storage.local.get({
    [STORAGE_KEY_DOMAINS]: {},
  });
  return data[STORAGE_KEY_DOMAINS] || {};
}

async function updateBadgeForTab(tabId, url) {
  if (!tabId) return;
  const hostname = extractHostname(url);

  if (!hostname) {
    await chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    return;
  }

  const enabledDomains = await getEnabledDomains();
  const isEnabled = Boolean(enabledDomains[hostname]);

  await chrome.action
    .setBadgeText({ tabId, text: isEnabled ? 'ON' : '' })
    .catch(() => {});
  await chrome.action
    .setBadgeBackgroundColor({
      tabId,
      color: isEnabled ? '#5C1A2B' : '#4A1221',
    })
    .catch(() => {});
  if (chrome.action.setBadgeTextColor) {
    await chrome.action
      .setBadgeTextColor({
        tabId,
        color: '#FFFFFF',
      })
      .catch(() => {});
  }
}

async function updateActiveTabBadge() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    await updateBadgeForTab(tab.id, tab.url);
  }
}

async function ensureContentScriptsInjected(tabId) {
  try {
    const pingResults = await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      world: 'ISOLATED',
      func: () => Boolean(window.__allowCopyPasteContentLoaded),
    });

    const alreadyLoaded = pingResults?.[0]?.result === true;
    if (!alreadyLoaded) {
      await chrome.scripting.insertCSS({
        target: { tabId, allFrames: true },
        files: ['allow-copy.css'],
      });
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        world: 'MAIN',
        files: ['monaco-bridge.js'],
      });
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        world: 'ISOLATED',
        files: ['content.js'],
      });
    }
  } catch {
    // Restricted browser pages cannot be scripted.
  }
}

async function dispatchForcePaste(tabId, providedText = null, frameId = undefined) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab || !extractHostname(tab.url)) {
    return { ok: false, error: 'Unsupported page URL' };
  }

  await ensureContentScriptsInjected(tabId);

  try {
    const options = typeof frameId === 'number' ? { frameId } : undefined;
    const response = await chrome.tabs.sendMessage(
      tabId,
      { type: 'FORCE_PASTE', text: providedText },
      options
    );
    return response || { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Unable to reach active tab' };
  }
}

async function captureVisibleTabPayload(tab) {
  if (!tab || typeof tab.windowId !== 'number') {
    return { ok: false, error: 'No active tab window available' };
  }

  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: 'png',
    });
    const capture = {
      dataUrl,
      title: tab.title || 'Current Tab',
      url: tab.url || '',
      hostname: extractHostname(tab.url) || 'browser-tab',
      capturedAt: Date.now(),
    };
    await chrome.storage.local.set({ [STORAGE_KEY_CAPTURE]: capture });
    chrome.runtime
      .sendMessage({ type: 'SIDEPANEL_CAPTURE_UPDATED', capture })
      .catch(() => {});
    return { ok: true, capture };
  } catch (err) {
    const errorMsg =
      err?.message || 'Press Alt+5 on the target tab to grant capture access.';
    chrome.runtime
      .sendMessage({ type: 'SIDEPANEL_CAPTURE_ERROR', error: errorMsg })
      .catch(() => {});
    return { ok: false, error: errorMsg };
  }
}

function setupContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'force-paste',
      title: 'Force Paste',
      contexts: ['editable', 'page', 'selection', 'frame'],
    });

    chrome.contextMenus.create({
      id: 'open-ai-sidepanel',
      title: 'Ask Screen Assistant',
      contexts: ['page', 'selection', 'image'],
    });
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get([STORAGE_KEY_DOMAINS]);
  if (!existing[STORAGE_KEY_DOMAINS]) {
    await chrome.storage.local.set({ [STORAGE_KEY_DOMAINS]: {} });
  }
  setupContextMenu();
  await updateActiveTabBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  setupContextMenu();
  await updateActiveTabBadge();
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab) {
    await updateBadgeForTab(tab.id, tab.url);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    await updateBadgeForTab(tabId, changeInfo.url || tab?.url);
  }
});

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    await updateActiveTabBadge();
  }
});

chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY_DOMAINS]) {
    await updateActiveTabBadge();
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === 'force-paste') {
    await dispatchForcePaste(tab.id, null, info.frameId);
    return;
  }

  if (info.menuItemId === 'open-ai-sidepanel') {
    if (typeof tab.windowId === 'number') {
      chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
    }
    await captureVisibleTabPayload(tab);
  }
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === 'open-ai-sidepanel') {
    // Open side panel immediately while user gesture is active
    let targetTab = tab;
    if (targetTab && typeof targetTab.windowId === 'number') {
      chrome.sidePanel.open({ windowId: targetTab.windowId }).catch(() => {});
    } else {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      targetTab = activeTab;
      if (targetTab && typeof targetTab.windowId === 'number') {
        chrome.sidePanel.open({ windowId: targetTab.windowId }).catch(() => {});
      }
    }

    if (targetTab) {
      await captureVisibleTabPayload(targetTab);
    }
    return;
  }

  if (command === 'force-paste') {
    let targetTab = tab;
    if (!targetTab?.id) {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      targetTab = activeTab;
    }
    if (!targetTab?.id) return;
    await dispatchForcePaste(targetTab.id);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'POPUP_TOGGLE_DOMAIN') {
    (async () => {
      const tab = await chrome.tabs.get(message.tabId).catch(() => null);
      if (!tab) {
        sendResponse({ ok: false, error: 'Tab not found' });
        return;
      }
      const hostname = extractHostname(tab.url);
      if (!hostname) {
        sendResponse({ ok: false, error: 'Restricted page' });
        return;
      }

      const enabledDomains = await getEnabledDomains();
      const updated = { ...enabledDomains };
      if (message.enabled) {
        updated[hostname] = true;
      } else {
        delete updated[hostname];
      }

      await chrome.storage.local.set({ [STORAGE_KEY_DOMAINS]: updated });
      await ensureContentScriptsInjected(tab.id);
      await chrome.tabs
        .sendMessage(tab.id, {
          type: 'SET_DOMAIN_ENABLED',
          enabled: Boolean(message.enabled),
        })
        .catch(() => {});
      await updateBadgeForTab(tab.id, tab.url);

      sendResponse({ ok: true, hostname, enabled: Boolean(message.enabled) });
    })();
    return true;
  }

  if (message?.type === 'POPUP_FORCE_PASTE') {
    (async () => {
      const result = await dispatchForcePaste(
        message.tabId,
        message.text ?? null
      );
      sendResponse(result);
    })();
    return true;
  }

  if (message?.type === 'SIDEPANEL_CAPTURE_SCREEN') {
    (async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const result = await captureVisibleTabPayload(tab);
      sendResponse(result);
    })();
    return true;
  }

  if (message?.type === 'SIDEPANEL_FORCE_PASTE') {
    (async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab?.id) {
        sendResponse({ ok: false, error: 'No active tab found' });
        return;
      }
      const result = await dispatchForcePaste(tab.id, message.text ?? null);
      sendResponse(result);
    })();
    return true;
  }

  if (message?.type === 'POPUP_OPEN_SIDEPANEL') {
    (async () => {
      const tab = message.tabId
        ? await chrome.tabs.get(message.tabId).catch(() => null)
        : null;
      const targetTab =
        tab ||
        (
          await chrome.tabs.query({
            active: true,
            currentWindow: true,
          })
        )[0];
      if (!targetTab) {
        sendResponse({ ok: false, error: 'No active tab found' });
        return;
      }
      const result = await captureVisibleTabPayload(targetTab);
      sendResponse(result);
    })();
    return true;
  }
});
