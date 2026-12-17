import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  ShieldCheck,
  ShieldOff,
  Terminal,
} from 'lucide-react';
import { EXTENSION_FILES, downloadExtensionZip } from './extensionBundle';

type ActiveSection = 'sandbox' | 'files' | 'install';

const SAMPLE_SNIPPET = `function mergeIntervals(intervals) {
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const item of intervals) {
    if (!merged.length || merged[merged.length - 1][1] < item[0]) {
      merged.push([...item]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], item[1]);
    }
  }
  return merged;
}`;

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('sandbox');
  const [selectedFilePath, setSelectedFilePath] = useState<string>('manifest.json');
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState<boolean>(false);

  // Live Sandbox State
  const [domainEnabled, setDomainEnabled] = useState<boolean>(false);
  const [clipboardBuffer, setClipboardBuffer] = useState<string>(SAMPLE_SNIPPET);
  const [editorText, setEditorText] = useState<string>(
    '// Paste is blocked here by default. Press Alt+Shift+D or click Force Paste.\n'
  );
  const [lastEventNote, setLastEventNote] = useState<string>('Idle');
  const [showPastedToast, setShowPastedToast] = useState<boolean>(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const selectedFile = useMemo(
    () => EXTENSION_FILES.find((f) => f.path === selectedFilePath) || EXTENSION_FILES[0],
    [selectedFilePath]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && (e.key.toLowerCase() === 'd' || e.code === 'KeyD')) {
        e.preventDefault();
        triggerForcePaste();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  async function handleDownloadZip() {
    setDownloadingZip(true);
    try {
      await downloadExtensionZip();
    } finally {
      setDownloadingZip(false);
    }
  }

  async function handleCopyFile(path: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedFile(path);
      setTimeout(() => setCopiedFile(null), 1600);
    } catch {
      setCopiedFile(null);
    }
  }

  function triggerToast() {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setShowPastedToast(true);
    toastTimerRef.current = window.setTimeout(() => {
      setShowPastedToast(false);
      toastTimerRef.current = null;
    }, 2000);
  }

  function handleToggleDomain() {
    const next = !domainEnabled;
    setDomainEnabled(next);
    setLastEventNote(
      next
        ? 'Domain enabled: user-select: text active and capture listeners unblocking events'
        : 'Domain disabled: site copy and selection restrictions active'
    );
  }

  function handleBlockedAction(
    eventName: string,
    e: React.SyntheticEvent | React.ClipboardEvent | React.MouseEvent
  ) {
    if (!domainEnabled) {
      e.preventDefault();
      setLastEventNote(`Site blocked "${eventName}"`);
    } else {
      setLastEventNote(`Allowed "${eventName}"`);
    }
  }

  function triggerForcePaste() {
    if (!clipboardBuffer) return;
    const el = textareaRef.current;
    if (el) {
      const start = el.selectionStart ?? editorText.length;
      const end = el.selectionEnd ?? editorText.length;
      const next = editorText.slice(0, start) + clipboardBuffer + editorText.slice(end);
      setEditorText(next);
      requestAnimationFrame(() => {
        el.focus();
        const caret = start + clipboardBuffer.length;
        el.setSelectionRange(caret, caret);
      });
    } else {
      setEditorText((prev) => prev + clipboardBuffer);
    }
    setLastEventNote('Force Paste inserted full payload instantly');
    triggerToast();
  }

  const editorLines = editorText.split('\n');

  return (
    <div className="min-h-screen bg-[#0b0d12] text-slate-100 flex flex-col">
      {/* Top Bar: 3-zone contract */}
      <header className="border-b border-slate-800/90 bg-[#0e1118]/95 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('sandbox');
            }}
            className="text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Allow Copy &amp; Force Paste
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveSection('sandbox')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeSection === 'sandbox'
                  ? 'border-[#8C2943] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Live Sandbox
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('files')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeSection === 'files'
                  ? 'border-[#8C2943] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Extension Files
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('install')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeSection === 'install'
                  ? 'border-[#8C2943] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Install Guide
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloadingZip}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#5C1A2B] hover:bg-[#722237] border border-[#8C2943] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{downloadingZip ? 'Bundling...' : 'Download ZIP'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-8 flex flex-col gap-8">
        {/* Hero Overview */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-800/80">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex items-center gap-2.5 text-xs text-slate-400 font-mono">
              <span>Manifest V3</span>
              <span aria-hidden="true">·</span>
              <span>3-Tier Force Paste</span>
              <span aria-hidden="true">·</span>
              <span>Zero Tracking</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-50 text-balance">
              Instant Copy Unblocking and Force Paste for Strict Web Editors
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed max-w-[66ch]">
              Toggle per-domain copy unblocking without reloading the tab, or press{' '}
              <kbd className="font-mono text-slate-200">Alt+Shift+D</kbd> to insert clipboard text
              all at once into code editors, hidden textareas, and standard inputs.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6 shrink-0 text-left">
            <div>
              <div className="text-xs text-slate-400">Hotkey</div>
              <div className="text-base font-semibold text-slate-100 font-mono mt-0.5">
                Alt+Shift+D
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Permissions</div>
              <div className="text-base font-semibold text-slate-100 tabular-nums mt-0.5">
                5 Scoped
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Toast Duration</div>
              <div className="text-base font-semibold text-slate-100 tabular-nums font-mono mt-0.5">
                2.0s
              </div>
            </div>
          </div>
        </section>

        {/* Live Sandbox */}
        {activeSection === 'sandbox' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Authentic 260px Wine & White Popup Preview */}
            <div className="lg:col-span-4 flex flex-col gap-5">
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-400">
                  Extension Popup (260px Wine &amp; White)
                </div>

                {/* Exact 260px Popup Replica */}
                <div
                  className="w-[260px] bg-[#4A1221] text-white p-[14px] rounded-[6px] border border-[#722237] flex flex-col gap-[10px]"
                  style={{
                    fontFamily:
                      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                  }}
                >
                  <div className="bg-[#5C1A2B] border border-[#722237] rounded-[6px] px-[11px] py-[10px] flex flex-col gap-[3px]">
                    <div className="text-[13px] font-semibold text-white tracking-tight">
                      Allow Copy &amp; Force Paste
                    </div>
                    <div className="font-mono text-[12px] text-[#F3E8EB] truncate">
                      sandbox.example.com
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleDomain}
                    aria-pressed={domainEnabled}
                    className="w-full flex items-center justify-between px-[12px] py-[9px] bg-white hover:bg-[#F3E8EB] text-[#4A1221] border border-[#722237] rounded-[5px] text-[12.5px] font-semibold transition-colors duration-100 cursor-pointer"
                  >
                    <span>Allow Copy</span>
                    <span className="text-[12px] font-bold">
                      {domainEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={triggerForcePaste}
                    className="w-full flex items-center justify-between px-[12px] py-[9px] bg-white hover:bg-[#F3E8EB] text-[#4A1221] border border-[#722237] rounded-[5px] text-[12.5px] font-semibold transition-colors duration-100 cursor-pointer"
                  >
                    <span>Force Paste</span>
                    <kbd className="font-mono text-[11px] font-semibold text-[#5C1A2B]">
                      Alt+Shift+D
                    </kbd>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="clipboard-buffer" className="text-xs text-slate-400 block">
                  Simulated clipboard text (used by Force Paste)
                </label>
                <textarea
                  id="clipboard-buffer"
                  value={clipboardBuffer}
                  onChange={(e) => setClipboardBuffer(e.target.value)}
                  rows={7}
                  className="w-full rounded-lg border border-slate-800 bg-[#0e1118] p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-[#8C2943]"
                />
              </div>
            </div>

            {/* Right Column: Blocked Page + Editor Simulator */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              <div className="rounded-lg border border-slate-800 bg-[#0e1118] p-5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    {domainEnabled ? (
                      <ShieldOff className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                    )}
                    <span>Protected Text Region</span>
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    {domainEnabled ? 'user-select: text !important' : 'user-select: none'}
                  </span>
                </div>

                <div
                  onCopy={(e) => handleBlockedAction('copy', e)}
                  onCut={(e) => handleBlockedAction('cut', e)}
                  onContextMenu={(e) => handleBlockedAction('contextmenu', e)}
                  className={`rounded-md border border-slate-800 bg-[#090b10] p-4 text-sm leading-relaxed text-slate-300 ${
                    domainEnabled ? 'select-text cursor-text' : 'select-none cursor-not-allowed'
                  }`}
                >
                  This block simulates a website that disables text selection, copying, and right-click
                  context menus. Toggle Allow Copy to ON in the wine popup on the left to immediately
                  unblock selection and copying without reloading.
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0e1118] overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    <Terminal className="w-4 h-4 text-slate-300" />
                    <span>Blocked Editor Target</span>
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    Press Alt+Shift+D or click Force Paste
                  </span>
                </div>

                <div className="flex bg-[#090b10] min-h-[250px]">
                  <div
                    aria-hidden="true"
                    className="py-4 px-3 text-right font-mono text-xs text-slate-600 select-none border-r border-slate-800/80 tabular-nums leading-6"
                  >
                    {editorLines.map((_, idx) => (
                      <div key={idx}>{idx + 1}</div>
                    ))}
                  </div>

                  <textarea
                    ref={textareaRef}
                    value={editorText}
                    onChange={(e) => setEditorText(e.target.value)}
                    onPaste={(e) => handleBlockedAction('paste', e)}
                    onCopy={(e) => handleBlockedAction('copy', e)}
                    onContextMenu={(e) => handleBlockedAction('contextmenu', e)}
                    spellCheck={false}
                    rows={11}
                    className="flex-1 w-full bg-transparent p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none resize-y"
                  />
                </div>

                <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between gap-4 text-xs">
                  <span className="text-slate-300">{lastEventNote}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditorText(
                        '// Paste is blocked here by default. Press Alt+Shift+D or click Force Paste.\n'
                      )
                    }
                    className="font-mono text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Extension Source Files */}
        {activeSection === 'files' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 rounded-lg border border-slate-800 bg-[#0e1118] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>extension/</span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {EXTENSION_FILES.length} files + 3 icons
                </span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {EXTENSION_FILES.map((file) => {
                  const isActive = file.path === selectedFile.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedFilePath(file.path)}
                      className={`w-full px-4 py-3 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                        isActive ? 'bg-[#5C1A2B]/35' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <FileCode2
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isActive ? 'text-white' : 'text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold text-slate-100 truncate">
                          {file.path}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                          {file.summary}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div className="lg:col-span-8 rounded-lg border border-slate-800 bg-[#0e1118] overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-sm font-semibold text-slate-100 truncate">
                    extension/{selectedFile.path}
                  </span>
                  <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                    {selectedFile.content.split('\n').length} lines ·{' '}
                    {new Blob([selectedFile.content]).size} B
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyFile(selectedFile.path, selectedFile.content)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-[#141821] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer shrink-0"
                >
                  {copiedFile === selectedFile.path ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy file</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="p-5 overflow-x-auto max-h-[600px] text-xs font-mono leading-relaxed text-slate-200 bg-[#090b10]">
                <code>{selectedFile.content}</code>
              </pre>
            </div>
          </section>
        )}

        {/* Installation Guide */}
        {activeSection === 'install' && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="rounded-lg border border-slate-800 bg-[#0e1118] p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-100">
                01. Load Unpacked in Chrome
              </h2>
              <ol className="space-y-3 text-sm text-slate-300 list-decimal list-inside">
                <li>
                  Click <strong className="text-slate-100">Download ZIP</strong> in the top bar
                  and extract <code className="text-slate-200">allow-copy-force-paste-v1.0.0.zip</code>.
                </li>
                <li>
                  Open <code className="text-slate-200">chrome://extensions</code> in Chrome.
                </li>
                <li>
                  Enable <strong className="text-slate-100">Developer mode</strong> in the top-right
                  corner.
                </li>
                <li>
                  Click <strong className="text-slate-100">Load unpacked</strong> and select the
                  extracted folder containing <code className="text-slate-200">manifest.json</code>.
                </li>
                <li>
                  Turn the extension <strong className="text-slate-100">ON</strong> for any site or
                  press <kbd className="font-mono text-xs text-slate-200">Alt+Shift+D</kbd> to force
                  paste immediately.
                </li>
              </ol>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0e1118] p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-100">
                02. Silent 3-Tier Insertion Architecture
              </h2>
              <div className="space-y-3 text-sm text-slate-300">
                <div>
                  <div className="font-medium text-slate-100">
                    Tier 1 · Code Editor API (MAIN World)
                  </div>
                  <p className="text-slate-400 text-xs mt-1 leading-relaxed">
                    Uses <code className="text-slate-200">world: &quot;MAIN&quot;</code> execution
                    to check for <code className="text-slate-200">window.monaco.editor.getEditors()</code>{' '}
                    and insert the full payload via <code className="text-slate-200">executeEdits</code>.
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="font-medium text-slate-100">
                    Tier 2 · Hidden Editor Textarea
                  </div>
                  <p className="text-slate-400 text-xs mt-1 leading-relaxed">
                    Targets active <code className="text-slate-200">.monaco-editor textarea.inputarea</code>{' '}
                    using <code className="text-slate-200">document.execCommand(&quot;insertText&quot;)</code>{' '}
                    and synthetic <code className="text-slate-200">InputEvent</code> /{' '}
                    <code className="text-slate-200">ClipboardEvent</code> dispatches.
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="font-medium text-slate-100">
                    Tier 3 · Standard Fields
                  </div>
                  <p className="text-slate-400 text-xs mt-1 leading-relaxed">
                    Uses native prototype value setters and <code className="text-slate-200">input</code>{' '}
                    / <code className="text-slate-200">change</code> events on standard{' '}
                    <code className="text-slate-200">&lt;input&gt;</code>,{' '}
                    <code className="text-slate-200">&lt;textarea&gt;</code>, and{' '}
                    <code className="text-slate-200">contentEditable</code> elements.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* 2-Second Bottom-Right Confirmation Toast (matches extension content.js) */}
      {showPastedToast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '18px',
            right: '18px',
            zIndex: 2147483647,
            pointerEvents: 'none',
            backgroundColor: '#5C1A2B',
            color: '#FFFFFF',
            border: '1px solid rgba(255,255,255,0.2)',
            borderRadius: '6px',
          }}
          className="inline-flex items-center gap-1.5 px-3 py-[7px] text-xs font-semibold leading-none shadow-lg"
        >
          <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
          <span>Pasted</span>
        </div>
      )}
    </div>
  );
}
