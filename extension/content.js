(() => {
  if (window.__allowCopyPasteContentLoaded) return;
  window.__allowCopyPasteContentLoaded = true;

  const STORAGE_KEY_DOMAINS = 'enabledDomains';
  const BRIDGE_REQ_EVENT = '__ALLOW_COPY_PASTE_BRIDGE__';
  const BRIDGE_RES_EVENT = '__ALLOW_COPY_PASTE_BRIDGE_RESULT__';
  const TOAST_ID = '__allow_copy_paste_toast__';
  const BLOCKED_EVENTS = [
    'copy',
    'cut',
    'paste',
    'contextmenu',
    'selectstart',
    'dragstart',
  ];

  let isDomainEnabled = false;
  let lastFocusedEditable = null;

  function getCurrentHostname() {
    try {
      return window.location.hostname || '';
    } catch {
      return '';
    }
  }

  function clearInlineHandlers(target) {
    if (!target) return;
    for (const evt of BLOCKED_EVENTS) {
      const prop = `on${evt}`;
      try {
        if (target[prop]) {
          target[prop] = null;
        }
      } catch {
        // Ignore read-only properties
      }
    }
  }

  function applyProtectionBypass(enabled) {
    isDomainEnabled = Boolean(enabled);
    const root = document.documentElement;
    if (root) {
      if (isDomainEnabled) {
        root.setAttribute('data-allow-copy-paste', 'true');
      } else {
        root.removeAttribute('data-allow-copy-paste');
      }
    }

    if (isDomainEnabled) {
      clearInlineHandlers(document);
      if (document.body) {
        clearInlineHandlers(document.body);
      }
    }
  }

  function handleBlockedEvent(event) {
    if (!isDomainEnabled) return;
    event.stopImmediatePropagation();
  }

  for (const eventName of BLOCKED_EVENTS) {
    window.addEventListener(eventName, handleBlockedEvent, {
      capture: true,
      passive: false,
    });
  }

  function isEditableNode(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.readOnly && !el.disabled;
    if (tag === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      const textTypes = new Set([
        'text',
        'search',
        'url',
        'tel',
        'email',
        'password',
        'number',
      ]);
      return textTypes.has(type) && !el.readOnly && !el.disabled;
    }
    if (el.isContentEditable) return true;
    if (el.closest && el.closest('.monaco-editor')) return true;
    return false;
  }

  window.addEventListener(
    'focusin',
    (event) => {
      if (isEditableNode(event.target)) {
        lastFocusedEditable = event.target;
      }
    },
    true
  );

  async function syncDomainStateFromStorage() {
    const hostname = getCurrentHostname();
    if (!hostname) return;
    try {
      const result = await chrome.storage.local.get({
        [STORAGE_KEY_DOMAINS]: {},
      });
      const domains = result[STORAGE_KEY_DOMAINS] || {};
      applyProtectionBypass(Boolean(domains[hostname]));
    } catch {
      // Ignore storage access failures in restricted frames
    }
  }

  syncDomainStateFromStorage();

  document.addEventListener('DOMContentLoaded', () => {
    if (isDomainEnabled) {
      applyProtectionBypass(true);
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY_DOMAINS]) return;
    const hostname = getCurrentHostname();
    const updated = changes[STORAGE_KEY_DOMAINS].newValue || {};
    applyProtectionBypass(Boolean(updated[hostname]));
  });

  async function readClipboardText() {
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      try {
        const text = await navigator.clipboard.readText();
        if (typeof text === 'string' && text.length > 0) {
          return text;
        }
      } catch {
        // Fall through to execCommand('paste') fallback
      }
    }

    const prevActive = document.activeElement;
    const temp = document.createElement('textarea');
    temp.setAttribute('aria-hidden', 'true');
    temp.style.cssText =
      'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
    (document.body || document.documentElement).appendChild(temp);
    temp.focus({ preventScroll: true });

    let pasted = '';
    try {
      document.execCommand('paste');
      pasted = temp.value || '';
    } catch {
      pasted = '';
    } finally {
      temp.remove();
      if (prevActive && typeof prevActive.focus === 'function') {
        prevActive.focus({ preventScroll: true });
      }
    }
    return pasted;
  }

  function isFrameEligible() {
    if (document.hasFocus()) return true;
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement) {
      if (isEditableNode(active)) return true;
    }
    if (lastFocusedEditable && document.contains(lastFocusedEditable)) {
      return true;
    }
    if (window === window.top) {
      return Boolean(
        document.querySelector(
          '.monaco-editor textarea.inputarea, textarea, input, [contenteditable="true"]'
        )
      );
    }
    return false;
  }

  function showPastedToast() {
    let targetDoc = document;
    try {
      if (window.top && window.top.document && window.top.document.body) {
        targetDoc = window.top.document;
      }
    } catch {
      targetDoc = document;
    }

    const host = targetDoc.body || targetDoc.documentElement;
    if (!host) return;

    const existing = targetDoc.getElementById(TOAST_ID);
    if (existing) {
      existing.remove();
    }

    const toast = targetDoc.createElement('div');
    toast.id = TOAST_ID;
    toast.setAttribute('role', 'status');
    toast.style.cssText = [
      'position:fixed',
      'bottom:18px',
      'right:18px',
      'z-index:2147483647',
      'pointer-events:none',
      'display:inline-flex',
      'align-items:center',
      'gap:6px',
      'padding:7px 12px',
      'background:#5C1A2B',
      'color:#FFFFFF',
      'border:1px solid rgba(255,255,255,0.2)',
      'border-radius:6px',
      'font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      'font-size:12px',
      'font-weight:600',
      'line-height:1',
      'box-shadow:0 4px 14px rgba(0,0,0,0.35)',
      'opacity:0',
      'transform:translateY(4px)',
      'transition:opacity 180ms ease,transform 180ms ease',
    ].join(';');

    const icon = targetDoc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('width', '13');
    icon.setAttribute('height', '13');
    icon.setAttribute('viewBox', '0 0 16 16');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('aria-hidden', 'true');
    const path = targetDoc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M3.2 8.4L6.4 11.6L12.8 4.6');
    path.setAttribute('stroke', '#FFFFFF');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    icon.appendChild(path);

    const label = targetDoc.createElement('span');
    label.textContent = 'Pasted';

    toast.appendChild(icon);
    toast.appendChild(label);
    host.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(4px)';
    }, 1780);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.remove();
      }
    }, 2000);
  }

  function sendForcePasteToMainBridge(text) {
    return new Promise((resolve) => {
      const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      let settled = false;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          window.removeEventListener(BRIDGE_RES_EVENT, onResult);
          resolve({ ok: false, error: 'Bridge timeout' });
        }
      }, 1500);

      function onResult(event) {
        let payload;
        try {
          payload =
            typeof event.detail === 'string'
              ? JSON.parse(event.detail)
              : event.detail;
        } catch {
          return;
        }
        if (!payload || payload.requestId !== requestId) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener(BRIDGE_RES_EVENT, onResult);
        resolve(payload);
      }

      window.addEventListener(BRIDGE_RES_EVENT, onResult);
      window.dispatchEvent(
        new CustomEvent(BRIDGE_REQ_EVENT, {
          detail: JSON.stringify({
            requestId,
            text,
          }),
        })
      );
    });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'SET_DOMAIN_ENABLED') {
      applyProtectionBypass(Boolean(message.enabled));
      sendResponse({ ok: true, enabled: isDomainEnabled });
      return false;
    }

    if (message?.type === 'FORCE_PASTE') {
      if (!isFrameEligible()) {
        return false;
      }

      (async () => {
        let text = typeof message.text === 'string' ? message.text : '';
        if (!text) {
          text = await readClipboardText();
        }
        if (!text) {
          sendResponse({ ok: false, error: 'Clipboard is empty' });
          return;
        }

        const result = await sendForcePasteToMainBridge(text);
        if (result?.ok) {
          showPastedToast();
        }
        sendResponse(result);
      })();

      return true;
    }

    return false;
  });
})();
