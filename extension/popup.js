const STORAGE_KEY_DOMAINS = 'enabledDomains';

const domainNameEl = document.getElementById('domainName');
const toggleBtn = document.getElementById('toggleBtn');
const toggleStateEl = document.getElementById('toggleState');
const forcePasteBtn = document.getElementById('forcePasteBtn');
const assistantBtn = document.getElementById('assistantBtn');

let activeTab = null;
let activeHostname = null;
let currentEnabled = false;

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

function renderToggle(enabled) {
  currentEnabled = Boolean(enabled);
  toggleBtn.setAttribute('aria-pressed', currentEnabled ? 'true' : 'false');
  toggleStateEl.textContent = currentEnabled ? 'ON' : 'OFF';
}

async function readClipboardFromPopup() {
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {
    // Fallback handled in content script using clipboardRead permission
  }
  return '';
}

async function initPopup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab || null;
  activeHostname = extractHostname(tab?.url);

  if (!activeTab || !activeHostname) {
    domainNameEl.textContent = 'Restricted page';
    domainNameEl.title = tab?.url || 'Restricted page';
    toggleBtn.disabled = true;
    forcePasteBtn.disabled = true;
    renderToggle(false);
    return;
  }

  domainNameEl.textContent = activeHostname;
  domainNameEl.title = activeHostname;

  const stored = await chrome.storage.local.get({
    [STORAGE_KEY_DOMAINS]: {},
  });
  const enabledDomains = stored[STORAGE_KEY_DOMAINS] || {};
  renderToggle(Boolean(enabledDomains[activeHostname]));
}

toggleBtn.addEventListener('click', async () => {
  if (!activeTab || !activeHostname) return;
  const nextEnabled = !currentEnabled;
  renderToggle(nextEnabled);

  const response = await chrome.runtime.sendMessage({
    type: 'POPUP_TOGGLE_DOMAIN',
    tabId: activeTab.id,
    enabled: nextEnabled,
  });

  if (!response?.ok) {
    renderToggle(!nextEnabled);
  }
});

forcePasteBtn.addEventListener('click', async () => {
  if (!activeTab || !activeHostname) return;
  const text = await readClipboardFromPopup();

  await chrome.runtime.sendMessage({
    type: 'POPUP_FORCE_PASTE',
    tabId: activeTab.id,
    text: text || null,
  });

  window.close();
});

assistantBtn.addEventListener('click', () => {
  if (activeTab && chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
    chrome.sidePanel.open({ windowId: activeTab.windowId }).catch(() => {});
  }
  if (activeTab) {
    chrome.runtime.sendMessage({
      type: 'POPUP_OPEN_SIDEPANEL',
      tabId: activeTab.id,
      windowId: activeTab.windowId,
    });
  }
  window.close();
});

initPopup();
