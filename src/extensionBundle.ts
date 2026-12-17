import JSZip from 'jszip';

import manifestRaw from '../extension/manifest.json?raw';
import backgroundRaw from '../extension/background.js?raw';
import contentRaw from '../extension/content.js?raw';
import monacoBridgeRaw from '../extension/monaco-bridge.js?raw';
import allowCopyCssRaw from '../extension/allow-copy.css?raw';
import popupHtmlRaw from '../extension/popup.html?raw';
import popupCssRaw from '../extension/popup.css?raw';
import popupJsRaw from '../extension/popup.js?raw';
import readmeRaw from '../extension/README.md?raw';

import icon16Url from '../extension/icons/icon16.png?url';
import icon48Url from '../extension/icons/icon48.png?url';
import icon128Url from '../extension/icons/icon128.png?url';

export interface ExtensionFileEntry {
  path: string;
  language: string;
  summary: string;
  content: string;
}

export const EXTENSION_FILES: ExtensionFileEntry[] = [
  {
    path: 'manifest.json',
    language: 'json',
    summary: 'Manifest V3 config, narrow permissions, MAIN/ISOLATED scripts, Alt+Shift+D',
    content: manifestRaw,
  },
  {
    path: 'background.js',
    language: 'javascript',
    summary: 'Service worker for domain storage, ON badge, Force Paste menu, shortcuts',
    content: backgroundRaw,
  },
  {
    path: 'content.js',
    language: 'javascript',
    summary: 'Isolated world CSS override, capture unblockers, clipboard bridge, 2s toast',
    content: contentRaw,
  },
  {
    path: 'monaco-bridge.js',
    language: 'javascript',
    summary: 'MAIN world 3-tier Force Paste (editor API, hidden textarea, native inputs)',
    content: monacoBridgeRaw,
  },
  {
    path: 'allow-copy.css',
    language: 'css',
    summary: 'Overrides user-select: none when domain protection bypass is active',
    content: allowCopyCssRaw,
  },
  {
    path: 'popup.html',
    language: 'html',
    summary: 'Minimal 3-element Wine & White popup markup (strict CSP)',
    content: popupHtmlRaw,
  },
  {
    path: 'popup.css',
    language: 'css',
    summary: 'Wine-maroon (#4A1221) and crisp white (#FFFFFF) utility styling',
    content: popupCssRaw,
  },
  {
    path: 'popup.js',
    language: 'javascript',
    summary: 'Instant domain toggle and Force Paste button handlers',
    content: popupJsRaw,
  },
  {
    path: 'README.md',
    language: 'markdown',
    summary: 'Load unpacked steps and Alt+Shift+D usage guide',
    content: readmeRaw,
  },
];

async function fetchBinary(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load asset: ${url}`);
  }
  return response.arrayBuffer();
}

export async function downloadExtensionZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('allow-copy-force-paste');
  if (!root) {
    throw new Error('Could not initialize ZIP archive');
  }

  for (const file of EXTENSION_FILES) {
    root.file(file.path, file.content);
  }

  const iconsFolder = root.folder('icons');
  if (iconsFolder) {
    const [b16, b48, b128] = await Promise.all([
      fetchBinary(icon16Url),
      fetchBinary(icon48Url),
      fetchBinary(icon128Url),
    ]);
    iconsFolder.file('icon16.png', b16);
    iconsFolder.file('icon48.png', b48);
    iconsFolder.file('icon128.png', b128);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = 'allow-copy-force-paste-v1.0.0.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
