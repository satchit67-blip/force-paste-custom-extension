const STORAGE_KEY_CAPTURE = 'latestScreenCapture';
const STORAGE_KEY_API_KEY = 'geminiApiKey';

const recaptureBtn = document.getElementById('recaptureBtn');
const clearChatBtn = document.getElementById('clearChatBtn');
const settingsBtn = document.getElementById('settingsBtn');
const settingsDrawer = document.getElementById('settingsDrawer');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');

const captureEmpty = document.getElementById('captureEmpty');
const captureReady = document.getElementById('captureReady');
const thumbToggleBtn = document.getElementById('thumbToggleBtn');
const captureThumb = document.getElementById('captureThumb');
const captureTitle = document.getElementById('captureTitle');
const captureHost = document.getElementById('captureHost');
const dismissCaptureBtn = document.getElementById('dismissCaptureBtn');

const quickPromptBtns = Array.from(document.querySelectorAll('.prompt-btn'));
const chatThread = document.getElementById('chatThread');
const chatForm = document.getElementById('chatForm');
const promptInput = document.getElementById('promptInput');
const sendBtn = document.getElementById('sendBtn');

let currentCapture = null;
let geminiApiKey = '';
let conversationHistory = [];
let isRequestPending = false;

function renderCapture(capture) {
  currentCapture = capture || null;
  if (!currentCapture || !currentCapture.dataUrl) {
    captureEmpty.classList.remove('hidden');
    captureReady.classList.add('hidden');
    captureReady.classList.remove('is-expanded');
    return;
  }

  captureThumb.src = currentCapture.dataUrl;
  captureTitle.textContent = currentCapture.title || 'Captured Screen';
  captureHost.textContent = currentCapture.hostname || currentCapture.url || '';
  captureEmpty.classList.add('hidden');
  captureReady.classList.remove('hidden');
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return {
    mime_type: match[1],
    data: match[2],
  };
}

function parseContentSegments(text) {
  const segments = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        value: text.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: 'code',
      lang: match[1] || 'code',
      value: match[2].replace(/\n$/, ''),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      value: text.slice(lastIndex),
    });
  }

  return segments;
}

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const original = btn.textContent;
    btn.textContent = 'Copied';
    setTimeout(() => {
      btn.textContent = original;
    }, 1200);
  } catch {
    // Ignore clipboard failure
  }
}

async function forcePasteText(text, btn) {
  const original = btn.textContent;
  btn.textContent = 'Pasting...';
  const res = await chrome.runtime.sendMessage({
    type: 'SIDEPANEL_FORCE_PASTE',
    text,
  });
  btn.textContent = res?.ok ? 'Pasted' : 'Failed';
  setTimeout(() => {
    btn.textContent = original;
  }, 1400);
}

function renderChat() {
  chatThread.innerHTML = '';

  if (conversationHistory.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-chat';
    empty.textContent =
      'Ask anything about the captured screen. Replies can be copied or inserted directly into the active editor using Force Paste.';
    chatThread.appendChild(empty);
    return;
  }

  for (const msg of conversationHistory) {
    const wrapper = document.createElement('article');
    wrapper.className = `msg ${msg.role === 'user' ? 'msg-user' : 'msg-assistant'}`;

    const roleEl = document.createElement('div');
    roleEl.className = 'msg-role';
    roleEl.textContent = msg.role === 'user' ? 'You' : 'Assistant';
    wrapper.appendChild(roleEl);

    const segments = parseContentSegments(msg.text);
    for (const seg of segments) {
      if (seg.type === 'text') {
        const trimmed = seg.value.trim();
        if (!trimmed) continue;
        const p = document.createElement('div');
        p.className = 'msg-body';
        p.textContent = trimmed;
        wrapper.appendChild(p);
      } else {
        const codeBox = document.createElement('div');
        codeBox.className = 'code-block';

        const codeHead = document.createElement('div');
        codeHead.className = 'code-header';

        const langSpan = document.createElement('span');
        langSpan.textContent = seg.lang;
        codeHead.appendChild(langSpan);

        const codeActions = document.createElement('div');
        codeActions.className = 'code-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'mini-btn';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', () => copyText(seg.value, copyBtn));

        const pasteBtn = document.createElement('button');
        pasteBtn.type = 'button';
        pasteBtn.className = 'mini-btn';
        pasteBtn.textContent = 'Force Paste';
        pasteBtn.addEventListener('click', () => forcePasteText(seg.value, pasteBtn));

        codeActions.appendChild(copyBtn);
        codeActions.appendChild(pasteBtn);
        codeHead.appendChild(codeActions);
        codeBox.appendChild(codeHead);

        const pre = document.createElement('pre');
        pre.className = 'code-pre';
        const code = document.createElement('code');
        code.textContent = seg.value;
        pre.appendChild(code);
        codeBox.appendChild(pre);

        wrapper.appendChild(codeBox);
      }
    }

    if (msg.role === 'assistant' && !msg.isError && !msg.isPending) {
      const actions = document.createElement('div');
      actions.className = 'msg-actions';

      const copyAll = document.createElement('button');
      copyAll.type = 'button';
      copyAll.className = 'mini-btn';
      copyAll.textContent = 'Copy Reply';
      copyAll.addEventListener('click', () => copyText(msg.text, copyAll));

      const pasteAll = document.createElement('button');
      pasteAll.type = 'button';
      pasteAll.className = 'mini-btn';
      pasteAll.textContent = 'Force Paste Reply';
      pasteAll.addEventListener('click', () => forcePasteText(msg.text, pasteAll));

      actions.appendChild(copyAll);
      actions.appendChild(pasteAll);
      wrapper.appendChild(actions);
    }

    chatThread.appendChild(wrapper);
  }

  chatThread.scrollTop = chatThread.scrollHeight;
}

function setSendingState(sending) {
  isRequestPending = sending;
  sendBtn.disabled = sending;
  sendBtn.textContent = sending ? '...' : 'Send';
  for (const btn of quickPromptBtns) {
    btn.disabled = sending;
  }
}

async function sendPrompt(questionText) {
  const cleanPrompt = questionText.trim();
  if (!cleanPrompt || isRequestPending) return;

  if (!geminiApiKey) {
    settingsDrawer.classList.remove('hidden');
    apiKeyInput.focus();
    conversationHistory.push({
      role: 'assistant',
      isError: true,
      text: 'Please enter and save your Gemini API key in Settings above before sending a prompt.',
    });
    renderChat();
    return;
  }

  const priorTurns = conversationHistory
    .filter((m) => !m.isPending && !m.isError)
    .slice(-10)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));

  conversationHistory.push({ role: 'user', text: cleanPrompt });
  conversationHistory.push({
    role: 'assistant',
    text: 'Thinking...',
    isPending: true,
  });
  renderChat();
  setSendingState(true);

  const currentParts = [];
  const parsedImage = parseDataUrl(currentCapture?.dataUrl);
  if (parsedImage) {
    currentParts.push({
      inline_data: {
        mime_type: parsedImage.mime_type,
        data: parsedImage.data,
      },
    });
  }

  const pageContext = [
    currentCapture?.title ? `Page title: ${currentCapture.title}` : '',
    currentCapture?.url ? `Page URL: ${currentCapture.url}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  currentParts.push({
    text: pageContext ? `${pageContext}\n\n${cleanPrompt}` : cleanPrompt,
  });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
    geminiApiKey
  )}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'You are an Instant Screen Assistant inside a Chrome side panel. Be clear, direct, and concise. When providing code, wrap it in fenced markdown code blocks so the user can copy or Force Paste it.',
            },
          ],
        },
        contents: [
          ...priorTurns,
          {
            role: 'user',
            parts: currentParts,
          },
        ],
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data?.error?.message || `Gemini API returned HTTP ${response.status}`
      );
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts
      .map((part) => (typeof part.text === 'string' ? part.text : ''))
      .join('')
      .trim();

    if (!reply) {
      throw new Error('Gemini returned an empty response.');
    }

    conversationHistory[conversationHistory.length - 1] = {
      role: 'assistant',
      text: reply,
    };
  } catch (err) {
    conversationHistory[conversationHistory.length - 1] = {
      role: 'assistant',
      isError: true,
      text: `Gemini API error: ${err?.message || 'Request failed'}`,
    };
  } finally {
    setSendingState(false);
    renderChat();
  }
}

recaptureBtn.addEventListener('click', async () => {
  recaptureBtn.textContent = '...';
  const res = await chrome.runtime.sendMessage({
    type: 'SIDEPANEL_CAPTURE_SCREEN',
  });
  recaptureBtn.textContent = 'Capture';
  if (res?.ok && res.capture) {
    renderCapture(res.capture);
  } else {
    conversationHistory.push({
      role: 'assistant',
      isError: true,
      text: res?.error || 'Press Alt+5 on the active tab to capture the screen.',
    });
    renderChat();
  }
});

clearChatBtn.addEventListener('click', () => {
  conversationHistory = [];
  renderChat();
});

settingsBtn.addEventListener('click', () => {
  settingsDrawer.classList.toggle('hidden');
  if (!settingsDrawer.classList.contains('hidden')) {
    apiKeyInput.focus();
  }
});

saveApiKeyBtn.addEventListener('click', async () => {
  const nextKey = apiKeyInput.value.trim();
  geminiApiKey = nextKey;
  await chrome.storage.local.set({ [STORAGE_KEY_API_KEY]: nextKey });
  settingsDrawer.classList.add('hidden');
});

apiKeyInput.addEventListener('keydown', async (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    saveApiKeyBtn.click();
  }
});

thumbToggleBtn.addEventListener('click', () => {
  captureReady.classList.toggle('is-expanded');
});

dismissCaptureBtn.addEventListener('click', async () => {
  renderCapture(null);
  await chrome.storage.local.remove(STORAGE_KEY_CAPTURE);
});

for (const btn of quickPromptBtns) {
  btn.addEventListener('click', () => {
    const prompt = btn.getAttribute('data-prompt') || '';
    promptInput.value = '';
    sendPrompt(prompt);
  });
}

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const value = promptInput.value;
  promptInput.value = '';
  sendPrompt(value);
});

promptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    const value = promptInput.value;
    promptInput.value = '';
    sendPrompt(value);
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'SIDEPANEL_CAPTURE_UPDATED' && message.capture) {
    renderCapture(message.capture);
  }
  if (message?.type === 'SIDEPANEL_CAPTURE_ERROR' && message.error) {
    conversationHistory.push({
      role: 'assistant',
      isError: true,
      text: message.error,
    });
    renderChat();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY_CAPTURE]) {
    renderCapture(changes[STORAGE_KEY_CAPTURE].newValue || null);
  }
});

async function initSidePanel() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEY_CAPTURE]: null,
    [STORAGE_KEY_API_KEY]: '',
  });
  geminiApiKey = typeof stored[STORAGE_KEY_API_KEY] === 'string'
    ? stored[STORAGE_KEY_API_KEY].trim()
    : '';
  apiKeyInput.value = geminiApiKey;
  if (!geminiApiKey) {
    settingsDrawer.classList.remove('hidden');
  }
  renderCapture(stored[STORAGE_KEY_CAPTURE]);
  renderChat();
}

initSidePanel();
