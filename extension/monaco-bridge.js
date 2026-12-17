(() => {
  if (window.__allowCopyPasteBridgeLoaded) return;
  window.__allowCopyPasteBridgeLoaded = true;

  const BRIDGE_REQ_EVENT = '__ALLOW_COPY_PASTE_BRIDGE__';
  const BRIDGE_RES_EVENT = '__ALLOW_COPY_PASTE_BRIDGE_RESULT__';

  let lastFocusedEditable = null;

  function isCandidateTarget(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      return !el.disabled && !el.readOnly;
    }
    if (el.isContentEditable) return true;
    if (el.closest && el.closest('.monaco-editor')) return true;
    return false;
  }

  window.addEventListener(
    'focusin',
    (event) => {
      if (isCandidateTarget(event.target)) {
        lastFocusedEditable = event.target;
      }
    },
    true
  );

  function isVisibleElement(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function getMonacoNamespace() {
    if (window.monaco && window.monaco.editor) {
      return window.monaco;
    }
    if (typeof window.require === 'function') {
      try {
        const mod = window.require('vs/editor/editor.main');
        if (mod && mod.editor) return mod;
      } catch {
        // Ignore AMD lookup failures
      }
    }
    return null;
  }

  function isEditorReadOnly(editor, monacoNs) {
    try {
      const readOnlyOption = monacoNs?.editor?.EditorOption?.readOnly;
      if (readOnlyOption !== undefined && typeof editor.getOption === 'function') {
        return Boolean(editor.getOption(readOnlyOption));
      }
      if (typeof editor.getRawOptions === 'function') {
        return Boolean(editor.getRawOptions().readOnly);
      }
    } catch {
      // Ignore option probe errors
    }
    return false;
  }

  function findTargetMonacoEditor() {
    const monacoNs = getMonacoNamespace();
    if (!monacoNs || typeof monacoNs.editor.getEditors !== 'function') {
      return null;
    }

    const editors = monacoNs.editor.getEditors() || [];
    if (editors.length === 0) return null;

    const editableEditors = editors.filter((ed) => !isEditorReadOnly(ed, monacoNs));
    const pool = editableEditors.length > 0 ? editableEditors : editors;

    const active = document.activeElement;
    const byTextFocus = pool.find((ed) => ed.hasTextFocus?.());
    if (byTextFocus) return byTextFocus;

    const byWidgetFocus = pool.find((ed) => ed.hasWidgetFocus?.());
    if (byWidgetFocus) return byWidgetFocus;

    const byDomContains = pool.find((ed) => {
      const dom = ed.getDomNode?.();
      return dom && (dom.contains(active) || dom.contains(lastFocusedEditable));
    });
    if (byDomContains) return byDomContains;

    const visible = pool
      .map((ed) => ({ ed, dom: ed.getDomNode?.() }))
      .filter((item) => isVisibleElement(item.dom))
      .sort((a, b) => {
        const ra = a.dom.getBoundingClientRect();
        const rb = b.dom.getBoundingClientRect();
        return rb.width * rb.height - ra.width * ra.height;
      });

    if (visible.length > 0) {
      return visible[0].ed;
    }

    return pool[0];
  }

  function findMonacoTextarea() {
    const active = document.activeElement;
    if (
      active &&
      active.tagName === 'TEXTAREA' &&
      active.classList.contains('inputarea') &&
      active.closest('.monaco-editor')
    ) {
      return active;
    }

    if (
      lastFocusedEditable &&
      document.contains(lastFocusedEditable) &&
      lastFocusedEditable.tagName === 'TEXTAREA' &&
      lastFocusedEditable.classList.contains('inputarea')
    ) {
      return lastFocusedEditable;
    }

    const candidates = Array.from(
      document.querySelectorAll('.monaco-editor textarea.inputarea')
    ).filter((ta) => {
      const editorRoot = ta.closest('.monaco-editor');
      return editorRoot && isVisibleElement(editorRoot) && !ta.disabled;
    });

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      const ra = a.closest('.monaco-editor').getBoundingClientRect();
      const rb = b.closest('.monaco-editor').getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });

    return candidates[0];
  }

  function findGenericEditable() {
    const active = document.activeElement;
    if (isCandidateTarget(active) && !active.closest?.('.monaco-editor')) {
      return active;
    }
    if (
      lastFocusedEditable &&
      document.contains(lastFocusedEditable) &&
      isCandidateTarget(lastFocusedEditable) &&
      !lastFocusedEditable.closest?.('.monaco-editor')
    ) {
      return lastFocusedEditable;
    }

    return (
      document.querySelector(
        'textarea:not([disabled]):not([readonly]), input[type="text"]:not([disabled]):not([readonly]), input:not([type]):not([disabled]):not([readonly]), [contenteditable="true"]'
      ) || null
    );
  }

  function setNativeValueAndDispatch(el, text) {
    const proto =
      el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    const nativeSetter = descriptor && descriptor.set;

    const currentValue = el.value || '';
    const start =
      typeof el.selectionStart === 'number' ? el.selectionStart : currentValue.length;
    const end =
      typeof el.selectionEnd === 'number' ? el.selectionEnd : currentValue.length;

    const nextValue =
      currentValue.slice(0, start) + text + currentValue.slice(end);

    if (nativeSetter) {
      nativeSetter.call(el, nextValue);
    } else {
      el.value = nextValue;
    }

    const newCaret = start + text.length;
    try {
      el.setSelectionRange(newCaret, newCaret);
    } catch {
      // Some input types do not support setSelectionRange
    }

    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: false,
        inputType: 'insertFromPaste',
        data: text,
      })
    );
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function forcePaste(text) {
    // Tier 1: Code Editor API (e.g. Monaco Editor in MAIN world)
    const editor = findTargetMonacoEditor();
    if (editor) {
      try {
        editor.focus();
        const selection = editor.getSelection();
        if (selection && typeof editor.executeEdits === 'function') {
          editor.pushUndoStop?.();
          const applied = editor.executeEdits('force-paste', [
            {
              range: selection,
              text,
              forceMoveMarkers: true,
            },
          ]);
          editor.pushUndoStop?.();
          if (applied) {
            return { ok: true, tier: 'Tier 1' };
          }
        }
        if (typeof editor.trigger === 'function') {
          editor.trigger('keyboard', 'type', { text });
          return { ok: true, tier: 'Tier 1' };
        }
      } catch {
        // Fall through to Tier 2
      }
    }

    // Tier 2: Hidden Editor Textarea (.monaco-editor textarea.inputarea)
    const monacoTextarea = findMonacoTextarea();
    if (monacoTextarea) {
      monacoTextarea.focus({ preventScroll: true });

      let inserted = false;
      try {
        inserted = document.execCommand('insertText', false, text);
      } catch {
        inserted = false;
      }

      if (!inserted) {
        try {
          const dt = new DataTransfer();
          dt.setData('text/plain', text);
          monacoTextarea.dispatchEvent(
            new ClipboardEvent('paste', {
              bubbles: true,
              cancelable: true,
              clipboardData: dt,
            })
          );
        } catch {
          // Ignore ClipboardEvent restrictions
        }

        monacoTextarea.dispatchEvent(
          new InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            inputType: 'insertFromPaste',
            data: text,
          })
        );
        setNativeValueAndDispatch(monacoTextarea, text);
      }

      return { ok: true, tier: 'Tier 2' };
    }

    // Tier 3: Standard Fields (<input>, <textarea>, contentEditable)
    const generic = findGenericEditable();
    if (!generic) {
      return { ok: false, error: 'No focused editor or input field found' };
    }

    generic.focus({ preventScroll: true });

    if (generic.tagName === 'TEXTAREA' || generic.tagName === 'INPUT') {
      setNativeValueAndDispatch(generic, text);
      return { ok: true, tier: 'Tier 3' };
    }

    if (generic.isContentEditable) {
      let inserted = false;
      try {
        inserted = document.execCommand('insertText', false, text);
      } catch {
        inserted = false;
      }

      if (!inserted) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const textNode = document.createTextNode(text);
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        } else {
          generic.textContent = (generic.textContent || '') + text;
        }
        generic.dispatchEvent(
          new InputEvent('input', {
            bubbles: true,
            inputType: 'insertFromPaste',
            data: text,
          })
        );
      }
      return { ok: true, tier: 'Tier 3' };
    }

    return { ok: false, error: 'Unsupported target element' };
  }

  window.addEventListener(BRIDGE_REQ_EVENT, (event) => {
    let payload;
    try {
      payload =
        typeof event.detail === 'string'
          ? JSON.parse(event.detail)
          : event.detail;
    } catch {
      return;
    }
    if (!payload || !payload.requestId || typeof payload.text !== 'string') {
      return;
    }

    const result = forcePaste(payload.text);
    window.dispatchEvent(
      new CustomEvent(BRIDGE_RES_EVENT, {
        detail: JSON.stringify({ requestId: payload.requestId, ...result }),
      })
    );
  });
})();
