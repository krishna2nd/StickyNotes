import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  ColorPicker,
  Dropdown,
  Input,
  Modal,
  Popover,
  Segmented,
  Select,
  Tooltip,
  message,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  CssStyleStudioModal,
  FindReplaceModal,
  InsertMarqueeModal,
  InsertMediaModal,
  LayoutDesignerModal,
  type CssStudioApplyPayload,
} from '../components/htmlEditor/HtmlEditorDialogs';
import {
  LIST_ICON_PRESETS,
  escapeHtmlAttr,
  sanitizeRichHtml,
} from '../utils/htmlSanitizer';
import { HTML_BG_COLOR_PRESETS, HTML_FONT_COLOR_PRESETS } from '../utils/color';
import type { ContentDisplayProps, ContentEditorProps, ContentPlugin } from './contentTypes';

const { TextArea } = Input;

const BLOCK_OPTIONS = [
  { value: 'p', label: 'Paragraph' },
  { value: 'h1', label: 'Heading 1' },
  { value: 'h2', label: 'Heading 2' },
  { value: 'h3', label: 'Heading 3' },
  { value: 'h4', label: 'Heading 4' },
  { value: 'h5', label: 'Heading 5' },
  { value: 'h6', label: 'Heading 6' },
  { value: 'blockquote', label: 'Blockquote' },
  { value: 'pre', label: 'Preformatted' },
  { value: 'dt', label: 'Definition Term (dt)' },
  { value: 'dd', label: 'Definition Desc (dd)' },
];

const FONT_FAMILIES = [
  { value: '', label: 'Default Font' },
  { value: "'Plus Jakarta Sans', sans-serif", label: 'Plus Jakarta' },
  { value: "'DM Sans', sans-serif", label: 'DM Sans' },
  { value: 'Georgia, serif', label: 'Georgia Serif' },
  { value: "'JetBrains Mono', monospace", label: 'JetBrains Mono' },
  { value: "'Segoe Print', cursive", label: 'Handwriting' },
];

const FONT_SIZES = ['12px', '14px', '16px', '18px', '22px', '28px', '36px'];

function buildTableHtml(rows: number, cols: number): string {
  const headers = Array.from({ length: cols }, (_, c) => `<th>Header ${c + 1}</th>`).join('');
  const bodyRows = Array.from({ length: Math.max(1, rows - 1) }, () => {
    const cells = Array.from({ length: cols }, () => '<td>Cell</td>').join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<table><thead><tr>${headers}</tr></thead><tbody>${bodyRows}</tbody></table><p></p>`;
}

export const HtmlEditor: React.FC<ContentEditorProps> = ({
  value,
  onChange,
  onUploadImage,
  resolvedAttachments,
  onTogglePreview,
  isDark,
}) => {
  const [msgApi, contextHolder] = message.useMessage();
  const [mode, setMode] = useState<'rich' | 'source'>('rich');
  const [showBlocks, setShowBlocks] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const [activeBlock, setActiveBlock] = useState('p');
  const [domPath, setDomPath] = useState<string[]>(['p']);
  const [activeZIndex, setActiveZIndex] = useState<number | null>(null);
  const [textColor, setTextColor] = useState('#dc2626');
  const [bgColor, setBgColor] = useState('#fef08a');
  const [fontColorOpen, setFontColorOpen] = useState(false);
  const [bgColorOpen, setBgColorOpen] = useState(false);

  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [cssStudioOpen, setCssStudioOpen] = useState(false);
  const [mediaModalState, setMediaModalState] = useState<{
    open: boolean;
    tab: 'image' | 'video' | 'audio';
  }>({ open: false, tab: 'image' });
  const [layoutModalOpen, setLayoutModalOpen] = useState(false);
  const [marqueeModalOpen, setMarqueeModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [tableHover, setTableHover] = useState<{ r: number; c: number }>({ r: 3, c: 3 });
  const [tableGridOpen, setTableGridOpen] = useState(false);

  const editableRef = useRef<HTMLDivElement | null>(null);
  const lastExternalValue = useRef<string>(value);
  const lastModeRef = useRef<'rich' | 'source'>(mode);
  const lastAttachmentsKeyRef = useRef<string>('');
  const savedRangeRef = useRef<Range | null>(null);
  const selectedElementRef = useRef<HTMLElement | null>(null);

  // Encode blob URLs back to attachment://id before saving
  const serializeEditableHtml = useCallback(
    (root: HTMLDivElement): string => {
      let raw = root.innerHTML;
      if (resolvedAttachments) {
        for (const [id, blobUrl] of Object.entries(resolvedAttachments)) {
          if (blobUrl) {
            raw = raw.split(blobUrl).join(`attachment://${id}`);
          }
        }
      }
      return sanitizeRichHtml(raw);
    },
    [resolvedAttachments],
  );

  const commitFromDom = useCallback(() => {
    if (!editableRef.current) return;
    const clean = serializeEditableHtml(editableRef.current);
    lastExternalValue.current = clean;
    onChange(clean);
  }, [onChange, serializeEditableHtml]);

  useEffect(() => {
    const attachmentsKey = resolvedAttachments
      ? Object.entries(resolvedAttachments)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => `${k}:${v}`)
          .join('|')
      : '';
    const modeChanged = lastModeRef.current !== mode;
    const attachmentsChanged = lastAttachmentsKeyRef.current !== attachmentsKey;
    const valueChanged = value !== lastExternalValue.current;

    if (mode === 'rich' && editableRef.current && (modeChanged || attachmentsChanged || valueChanged)) {
      editableRef.current.innerHTML = sanitizeRichHtml(value, resolvedAttachments);
      lastExternalValue.current = value;
      lastAttachmentsKeyRef.current = attachmentsKey;
    }
    lastModeRef.current = mode;
  }, [value, mode, resolvedAttachments]);

  const captureSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editableRef.current) return;
    const range = sel.getRangeAt(0);
    if (!editableRef.current.contains(range.commonAncestorContainer)) return;

    savedRangeRef.current = range.cloneRange();
    let node: Node | null = range.startContainer;
    if (node.nodeType === Node.TEXT_NODE) {
      node = node.parentElement;
    }
    const el = node instanceof HTMLElement ? node : null;
    selectedElementRef.current = el;

    const tags: string[] = [];
    let cur: HTMLElement | null = el;
    while (cur && cur !== editableRef.current) {
      tags.unshift(cur.tagName.toLowerCase());
      cur = cur.parentElement;
    }
    setDomPath(tags.length > 0 ? tags : ['body']);

    const blockEl = el?.closest(
      'p,h1,h2,h3,h4,h5,h6,blockquote,pre,dt,dd',
    ) as HTMLElement | null;
    if (blockEl) {
      setActiveBlock(blockEl.tagName.toLowerCase());
    }
    const zTarget = getTargetBlockElement(el);
    if (zTarget && zTarget.style.zIndex) {
      const parsed = Number.parseInt(zTarget.style.zIndex, 10);
      setActiveZIndex(Number.isNaN(parsed) ? null : parsed);
    } else {
      setActiveZIndex(null);
    }
  }, []);

  const restoreSelection = useCallback(() => {
    editableRef.current?.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }, []);

  function getTargetBlockElement(fromEl: HTMLElement | null): HTMLElement | null {
    if (!editableRef.current) return null;
    if (fromEl && fromEl !== editableRef.current && editableRef.current.contains(fromEl)) {
      const block = fromEl.closest(
        'td,th,p,h1,h2,h3,h4,h5,h6,blockquote,pre,dt,dd,dl,ul,ol,li,header,nav,main,aside,footer,section,article,marquee,div,img,video,audio,span',
      );
      if (block instanceof HTMLElement && block !== editableRef.current) {
        return block;
      }
      return fromEl;
    }
    return null;
  }

  const exec = useCallback(
    (command: string, arg?: string) => {
      if (mode !== 'rich') return;
      restoreSelection();
      document.execCommand(command, false, arg);
      commitFromDom();
      captureSelection();
    },
    [mode, restoreSelection, commitFromDom, captureSelection],
  );

  const insertHtmlAtCursor = useCallback(
    (html: string) => {
      if (mode !== 'rich') {
        onChange(`${value}${value ? '\n' : ''}${html}`);
        return;
      }
      restoreSelection();
      const inserted = document.execCommand('insertHTML', false, html);
      if (!inserted && editableRef.current) {
        editableRef.current.insertAdjacentHTML('beforeend', html);
      }
      commitFromDom();
      captureSelection();
    },
    [mode, value, onChange, restoreSelection, commitFromDom, captureSelection],
  );

  const handleFormatBlock = (tag: string) => {
    setActiveBlock(tag);
    if (tag === 'dt' || tag === 'dd') {
      const selText = window.getSelection()?.toString().trim() || (tag === 'dt' ? 'Term' : 'Definition');
      insertHtmlAtCursor(`<dl><${tag}>${escapeHtmlAttr(selText)}</${tag}></dl>`);
      return;
    }
    exec('formatBlock', `<${tag}>`);
  };

  const applyInlineStyleToSelectionOrBlock = (
    styles: Record<string, string>,
    classNamesToAdd: string[] = [],
    propsToRemove: string[] = [],
  ) => {
    if (mode !== 'rich' || !editableRef.current) return;
    restoreSelection();
    const sel = window.getSelection();
    const hasTextSelection = Boolean(sel && !sel.isCollapsed && sel.toString().length > 0);

    if (hasTextSelection && sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (editableRef.current.contains(range.commonAncestorContainer)) {
        const frag = range.extractContents();
        const span = document.createElement('span');
        for (const cls of classNamesToAdd) {
          if (cls) span.classList.add(cls);
        }
        // Clear conflicting nested inline color/background declarations so the new choice always takes effect
        const propKeys = [...Object.keys(styles), ...propsToRemove];
        if (propKeys.length > 0) {
          const walker = document.createTreeWalker(frag, NodeFilter.SHOW_ELEMENT);
          let current = walker.nextNode();
          while (current) {
            if (current instanceof HTMLElement) {
              for (const prop of propKeys) {
                current.style.removeProperty(prop);
              }
              if (current.tagName.toLowerCase() === 'font' && propKeys.includes('color')) {
                current.removeAttribute('color');
              }
            }
            current = walker.nextNode();
          }
        }
        for (const prop of propsToRemove) {
          span.style.removeProperty(prop);
        }
        for (const [prop, val] of Object.entries(styles)) {
          if (val) span.style.setProperty(prop, val);
        }
        span.appendChild(frag);
        range.insertNode(span);

        // Keep the styled span selected so tweaking colours repeatedly updates the same text
        const nextRange = document.createRange();
        nextRange.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(nextRange);
        savedRangeRef.current = nextRange.cloneRange();
        selectedElementRef.current = span;

        commitFromDom();
        return;
      }
    }

    const target =
      getTargetBlockElement(selectedElementRef.current) ??
      (editableRef.current.firstElementChild as HTMLElement | null);
    if (target) {
      for (const cls of classNamesToAdd) {
        if (cls) target.classList.add(cls);
      }
      for (const prop of propsToRemove) {
        target.style.removeProperty(prop);
      }
      if (target.tagName.toLowerCase() === 'font' && propsToRemove.includes('color')) {
        target.removeAttribute('color');
      }
      for (const [prop, val] of Object.entries(styles)) {
        if (val) target.style.setProperty(prop, val);
      }
      commitFromDom();
      captureSelection();
    } else if (editableRef.current.textContent?.trim()) {
      const span = document.createElement('span');
      for (const [prop, val] of Object.entries(styles)) {
        if (val) span.style.setProperty(prop, val);
      }
      while (editableRef.current.firstChild) {
        span.appendChild(editableRef.current.firstChild);
      }
      editableRef.current.appendChild(span);
      commitFromDom();
      selectedElementRef.current = span;
    } else {
      msgApi.info('Select text or click inside an element first.');
    }
  };

  const applyColorStyle = (kind: 'color' | 'background-color', hex: string | null) => {
    if (kind === 'color') {
      if (hex) {
        setTextColor(hex);
        applyInlineStyleToSelectionOrBlock({ color: hex });
      } else {
        applyInlineStyleToSelectionOrBlock({}, [], ['color']);
      }
    } else if (hex) {
      setBgColor(hex);
      applyInlineStyleToSelectionOrBlock({ 'background-color': hex });
    } else {
      applyInlineStyleToSelectionOrBlock({}, [], ['background-color', 'background']);
    }
  };

  const handleApplyCssStudio = (payload: CssStudioApplyPayload) => {
    const styleMap: Record<string, string> = {};
    if (payload.textColor) styleMap.color = payload.textColor;
    if (payload.bgColor) styleMap['background-color'] = payload.bgColor;
    if (payload.gradientMode === 'background') {
      styleMap.background = payload.gradientCss;
      styleMap.color = '#ffffff';
      styleMap['border-radius'] = '6px';
      styleMap.padding = styleMap.padding ?? '4px 10px';
    } else if (payload.gradientMode === 'text') {
      styleMap.background = payload.gradientCss;
      styleMap['-webkit-background-clip'] = 'text';
      styleMap['-webkit-text-fill-color'] = 'transparent';
      styleMap.display = 'inline-block';
    }
    if (payload.fontSizePx) styleMap['font-size'] = `${payload.fontSizePx}px`;
    if (payload.textAlign) styleMap['text-align'] = payload.textAlign;
    if (payload.verticalAlign) styleMap['vertical-align'] = payload.verticalAlign;
    if (payload.marginPx !== null) styleMap.margin = `${payload.marginPx}px`;
    if (payload.paddingPx !== null) styleMap.padding = `${payload.paddingPx}px`;
    if (payload.columns && payload.columns > 1) {
      styleMap['column-count'] = String(payload.columns);
      styleMap['column-gap'] = '18px';
    }
    if (payload.zIndex !== null) {
      styleMap.position = 'relative';
      styleMap['z-index'] = String(payload.zIndex);
    }
    if (payload.customCss.trim()) {
      for (const decl of payload.customCss.split(';')) {
        const idx = decl.indexOf(':');
        if (idx > 0) {
          const prop = decl.slice(0, idx).trim();
          const val = decl.slice(idx + 1).trim();
          if (prop && val) styleMap[prop] = val;
        }
      }
    }
    applyInlineStyleToSelectionOrBlock(styleMap, payload.animationClass ? [payload.animationClass] : []);
  };

  const handleZIndexAction = (action: 'top' | 'up' | 'down' | 'bottom') => {
    if (mode !== 'rich' || !editableRef.current) return;
    const target = getTargetBlockElement(selectedElementRef.current);
    if (!target) {
      msgApi.info('Click inside a block or element to adjust its Z-index layer.');
      return;
    }
    const allElements = Array.from(editableRef.current.querySelectorAll<HTMLElement>('*'));
    const existingZs = allElements.map((el) => Number.parseInt(el.style.zIndex || '0', 10) || 0);
    const maxZ = Math.max(0, ...existingZs);
    const minZ = Math.min(0, ...existingZs);
    const currentZ = Number.parseInt(target.style.zIndex || '0', 10) || 0;

    let nextZ = currentZ;
    if (action === 'top') nextZ = maxZ + 1;
    else if (action === 'up') nextZ = currentZ + 1;
    else if (action === 'down') nextZ = currentZ - 1;
    else if (action === 'bottom') nextZ = Math.max(-10, minZ - 1);

    if (!target.style.position || target.style.position === 'static') {
      target.style.position = 'relative';
    }
    target.style.zIndex = String(nextZ);
    setActiveZIndex(nextZ);
    commitFromDom();
    msgApi.success(`Layer Z-index set to ${nextZ}.`);
  };

  const handleVerticalAlign = (valign: 'top' | 'middle' | 'bottom') => {
    const target = getTargetBlockElement(selectedElementRef.current);
    if (!target) {
      msgApi.info('Click inside a table cell, image, or block first.');
      return;
    }
    target.style.verticalAlign = valign;
    if (target.style.display === 'flex' || target.style.display === 'grid') {
      target.style.alignItems =
        valign === 'top' ? 'flex-start' : valign === 'middle' ? 'center' : 'flex-end';
    }
    commitFromDom();
  };

  const handleApplyCustomListIcon = (icon: string) => {
    if (mode !== 'rich' || !editableRef.current) return;
    restoreSelection();
    let ul = selectedElementRef.current?.closest('ul') as HTMLUListElement | null;
    if (!ul) {
      document.execCommand('insertUnorderedList', false);
      const sel = window.getSelection();
      const node = sel?.anchorNode instanceof HTMLElement ? sel.anchorNode : sel?.anchorNode?.parentElement;
      ul = node?.closest('ul') as HTMLUListElement | null;
    }
    if (ul) {
      if (icon) {
        ul.setAttribute('data-list-icon', icon);
      } else {
        ul.removeAttribute('data-list-icon');
      }
      commitFromDom();
    }
  };

  // Table operations when cursor is inside a table
  const getActiveCell = (): { cell: HTMLTableCellElement; row: HTMLTableRowElement; table: HTMLTableElement } | null => {
    const cell = selectedElementRef.current?.closest('td,th') as HTMLTableCellElement | null;
    const row = cell?.closest('tr') as HTMLTableRowElement | null;
    const table = row?.closest('table') as HTMLTableElement | null;
    if (!cell || !row || !table) return null;
    return { cell, row, table };
  };

  const handleTableAction = (
    action: 'row-above' | 'row-below' | 'del-row' | 'col-before' | 'col-after' | 'del-col' | 'toggle-th' | 'del-table',
  ) => {
    const ctx = getActiveCell();
    if (!ctx) {
      msgApi.info('Click inside a table cell first.');
      return;
    }
    const { cell, row, table } = ctx;
    const colIndex = cell.cellIndex;

    if (action === 'del-table') {
      table.remove();
    } else if (action === 'del-row') {
      row.remove();
    } else if (action === 'row-above' || action === 'row-below') {
      const targetIndex = action === 'row-above' ? row.rowIndex : row.rowIndex + 1;
      const newRow = table.insertRow(targetIndex);
      const colCount = row.cells.length || 2;
      for (let i = 0; i < colCount; i += 1) {
        const td = newRow.insertCell(i);
        td.textContent = 'Cell';
      }
    } else if (action === 'col-before' || action === 'col-after') {
      const insertAt = action === 'col-before' ? colIndex : colIndex + 1;
      for (const r of Array.from(table.rows)) {
        const isHeaderRow = r.parentElement?.tagName.toLowerCase() === 'thead' || r.cells[0]?.tagName.toLowerCase() === 'th';
        const newCell = document.createElement(isHeaderRow ? 'th' : 'td');
        newCell.textContent = isHeaderRow ? 'Header' : 'Cell';
        if (insertAt >= r.cells.length) {
          r.appendChild(newCell);
        } else {
          r.insertBefore(newCell, r.cells[insertAt]);
        }
      }
    } else if (action === 'del-col') {
      for (const r of Array.from(table.rows)) {
        if (r.cells[colIndex]) r.deleteCell(colIndex);
      }
    } else if (action === 'toggle-th') {
      const replacement = document.createElement(cell.tagName.toLowerCase() === 'th' ? 'td' : 'th');
      replacement.innerHTML = cell.innerHTML;
      replacement.setAttribute('style', cell.getAttribute('style') || '');
      cell.replaceWith(replacement);
    }

    commitFromDom();
    captureSelection();
  };

  const handleFindReplaceAll = (findText: string, replaceText: string, caseSensitive: boolean): number => {
    const flags = caseSensitive ? 'g' : 'gi';
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, flags);
    if (mode === 'source') {
      const matches = value.match(regex);
      if (!matches) return 0;
      onChange(value.replace(regex, replaceText));
      return matches.length;
    }
    if (!editableRef.current) return 0;
    const walker = document.createTreeWalker(editableRef.current, NodeFilter.SHOW_TEXT);
    let total = 0;
    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      if (current instanceof Text) textNodes.push(current);
      current = walker.nextNode();
    }
    for (const tn of textNodes) {
      const val = tn.nodeValue || '';
      const m = val.match(regex);
      if (m) {
        total += m.length;
        tn.nodeValue = val.replace(regex, replaceText);
      }
    }
    if (total > 0) commitFromDom();
    return total;
  };

  const handleInsertStrong = () => {
    if (mode !== 'rich') return;
    restoreSelection();
    const sel = window.getSelection();
    const text = sel?.toString() || 'Important text';
    insertHtmlAtCursor(`<strong>${escapeHtmlAttr(text)}</strong>`);
  };

  const handleInsertDefinitionList = () => {
    insertHtmlAtCursor(
      `<dl><dt>Definition Term (&lt;dt&gt;)</dt><dd>Detailed explanation or value (&lt;dd&gt;).</dd></dl><p></p>`,
    );
  };

  const handlePrint = () => {
    const clean = sanitizeRichHtml(value, resolvedAttachments);
    const win = window.open('', '_blank', 'width=820,height=700');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>StickyDiary Print</title><style>body{font-family:system-ui,sans-serif;padding:28px;line-height:1.55;}table{border-collapse:collapse;width:100%;}th,td{border:1px solid #ccc;padding:6px;}</style></head><body>${clean}</body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
  };

  const handleExportHtmlFile = () => {
    const clean = sanitizeRichHtml(value, resolvedAttachments);
    const blob = new Blob([`<!doctype html><html><meta charset="utf-8"><body>${clean}</body></html>`], {
      type: 'text/html;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'stickydiary-note.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Menubar Menus (TinyMCE style)
  const fileMenu: MenuProps['items'] = [
    {
      key: 'new',
      label: '📄 New document',
      onClick: () => {
        onChange('<p></p>');
        if (editableRef.current) editableRef.current.innerHTML = '<p></p>';
      },
    },
    ...(onTogglePreview
      ? [{ key: 'preview', label: '👁️ Toggle Preview', onClick: onTogglePreview }]
      : []),
    { key: 'print', label: '🖨️ Print...', onClick: handlePrint },
    { key: 'export', label: '📤 Export HTML file', onClick: handleExportHtmlFile },
  ];

  const editMenu: MenuProps['items'] = [
    { key: 'undo', label: '↩ Undo (Ctrl+Z)', onClick: () => exec('undo') },
    { key: 'redo', label: '↪ Redo (Ctrl+Y)', onClick: () => exec('redo') },
    { type: 'divider' },
    { key: 'cut', label: '✂️ Cut (Ctrl+X)', onClick: () => exec('cut') },
    { key: 'copy', label: '📋 Copy (Ctrl+C)', onClick: () => exec('copy') },
    {
      key: 'paste-text',
      label: '📝 Paste as plain text',
      onClick: async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) exec('insertText', text);
        } catch {
          msgApi.info('Use Ctrl+Shift+V to paste plain text.');
        }
      },
    },
    { type: 'divider' },
    { key: 'select-all', label: '☑️ Select all (Ctrl+A)', onClick: () => exec('selectAll') },
    { key: 'find', label: '🔍 Find and replace... (Ctrl+F)', onClick: () => setFindReplaceOpen(true) },
  ];

  const viewMenu: MenuProps['items'] = [
    { key: 'rich', label: `${mode === 'rich' ? '✓ ' : ''}Rich Visual Editor`, onClick: () => setMode('rich') },
    { key: 'source', label: `${mode === 'source' ? '✓ ' : ''}Source Code (< > HTML)`, onClick: () => setMode('source') },
    { type: 'divider' },
    {
      key: 'blocks',
      label: `${showBlocks ? '✓ ' : ''}Show semantic block outlines`,
      onClick: () => setShowBlocks((prev) => !prev),
    },
    {
      key: 'fullscreen',
      label: `${fullscreen ? '✓ ' : ''}Fullscreen editor`,
      onClick: () => setFullscreen((prev) => !prev),
    },
  ];

  const insertMenu: MenuProps['items'] = [
    { key: 'img', label: '🖼️ Image...', onClick: () => setMediaModalState({ open: true, tab: 'image' }) },
    { key: 'vid', label: '🎬 Video...', onClick: () => setMediaModalState({ open: true, tab: 'video' }) },
    { key: 'aud', label: '🔊 Audio...', onClick: () => setMediaModalState({ open: true, tab: 'audio' }) },
    {
      key: 'link',
      label: '🔗 Link...',
      onClick: () => {
        const url = window.prompt('Enter link URL (https://...)');
        if (url?.trim()) exec('createLink', url.trim());
      },
    },
    { type: 'divider' },
    { key: 'table', label: '⊞ Insert 3×3 Table', onClick: () => insertHtmlAtCursor(buildTableHtml(3, 3)) },
    { key: 'dl', label: '📖 Definition List (<dl><dt><dd>)', onClick: handleInsertDefinitionList },
    { key: 'blockquote', label: '❝ Blockquote', onClick: () => exec('formatBlock', '<blockquote>') },
    { key: 'marquee', label: '📜 Marquee Ticker (<marquee>)', onClick: () => setMarqueeModalOpen(true) },
    { key: 'hr', label: '― Horizontal Rule (<hr>)', onClick: () => exec('insertHorizontalRule') },
    { type: 'divider' },
    { key: 'layout', label: '🧩 Layout & Semantic Regions...', onClick: () => setLayoutModalOpen(true) },
  ];

  const formatMenu: MenuProps['items'] = [
    { key: 'bold', label: 'B  Bold (Ctrl+B)', onClick: () => exec('bold') },
    { key: 'strong', label: '💪 Strong (<strong>)', onClick: handleInsertStrong },
    { key: 'italic', label: 'I  Italic (Ctrl+I)', onClick: () => exec('italic') },
    { key: 'underline', label: 'U  Underline (Ctrl+U)', onClick: () => exec('underline') },
    { key: 'strike', label: 'S̶  Strikethrough', onClick: () => exec('strikeThrough') },
    { key: 'sup', label: 'x² Superscript', onClick: () => exec('superscript') },
    { key: 'sub', label: 'x₂ Subscript', onClick: () => exec('subscript') },
    {
      key: 'code',
      label: '</> Inline Code',
      onClick: () => applyInlineStyleToSelectionOrBlock({ 'font-family': 'monospace', background: 'rgba(127,127,127,0.14)', padding: '1px 4px', 'border-radius': '4px' }),
    },
    { type: 'divider' },
    { key: 'studio', label: '✨ CSS Styling, Gradient & Animations...', onClick: () => setCssStudioOpen(true) },
    { key: 'cols2', label: '▥ 2 Columns Layout', onClick: () => applyInlineStyleToSelectionOrBlock({ 'column-count': '2', 'column-gap': '20px' }) },
    { key: 'cols3', label: '▥ 3 Columns Layout', onClick: () => applyInlineStyleToSelectionOrBlock({ 'column-count': '3', 'column-gap': '18px' }) },
    { key: 'clear', label: '🧹 Clear Formatting', onClick: () => exec('removeFormat') },
  ];

  const tableMenu: MenuProps['items'] = [
    { key: 't33', label: '⊞ Insert 3×3 Table', onClick: () => insertHtmlAtCursor(buildTableHtml(3, 3)) },
    { key: 't44', label: '⊞ Insert 4×4 Table', onClick: () => insertHtmlAtCursor(buildTableHtml(4, 4)) },
    { type: 'divider' },
    { key: 'r-above', label: 'Insert row above', onClick: () => handleTableAction('row-above') },
    { key: 'r-below', label: 'Insert row below', onClick: () => handleTableAction('row-below') },
    { key: 'r-del', label: 'Delete row', onClick: () => handleTableAction('del-row') },
    { type: 'divider' },
    { key: 'c-before', label: 'Insert column before', onClick: () => handleTableAction('col-before') },
    { key: 'c-after', label: 'Insert column after', onClick: () => handleTableAction('col-after') },
    { key: 'c-del', label: 'Delete column', onClick: () => handleTableAction('del-col') },
    { type: 'divider' },
    { key: 'toggle-th', label: 'Toggle header cell (<th> / <td>)', onClick: () => handleTableAction('toggle-th') },
    { key: 'del-table', label: '🗑️ Delete table', danger: true, onClick: () => handleTableAction('del-table') },
  ];

  const layoutMenu: MenuProps['items'] = [
    { key: 'designer', label: '🧩 Open Layout Designer...', onClick: () => setLayoutModalOpen(true) },
    { type: 'divider' },
    { key: 'header', label: '<header> Insert Header', onClick: () => insertHtmlAtCursor('<header style="padding: 12px 16px; border-radius: 8px; border: 1px solid rgba(127,127,127,0.25);"><h2>Header</h2></header><p></p>') },
    { key: 'nav', label: '<nav> Insert Navigation', onClick: () => insertHtmlAtCursor('<nav style="display: flex; gap: 12px; padding: 8px 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25);"><a href="#a">Nav 1</a> <a href="#b">Nav 2</a></nav><p></p>') },
    { key: 'main', label: '<main> Insert Content', onClick: () => insertHtmlAtCursor('<main style="padding: 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25);"><p>Main content area...</p></main><p></p>') },
    { key: 'aside', label: '<aside> Insert Aside Sidebar', onClick: () => insertHtmlAtCursor('<aside style="padding: 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25); background: rgba(127,127,127,0.06);"><p>Aside callout...</p></aside><p></p>') },
    { key: 'footer', label: '<footer> Insert Footer', onClick: () => insertHtmlAtCursor('<footer style="padding: 8px 12px; border-top: 1px solid rgba(127,127,127,0.25); font-size: 0.9em;">Footer</footer><p></p>') },
    { type: 'divider' },
    { key: 'z-top', label: '⬆️ Z-index: Move Top (Front)', onClick: () => handleZIndexAction('top') },
    { key: 'z-up', label: '🔼 Z-index: Bring Forward (+1)', onClick: () => handleZIndexAction('up') },
    { key: 'z-down', label: '🔽 Z-index: Send Backward (-1)', onClick: () => handleZIndexAction('down') },
    { key: 'z-bottom', label: '⬇️ Z-index: Bottom Layer', onClick: () => handleZIndexAction('bottom') },
  ];

  const customListMenu: MenuProps['items'] = [
    ...LIST_ICON_PRESETS.map((preset) => ({
      key: preset.icon || 'default',
      label: preset.label,
      onClick: () => handleApplyCustomListIcon(preset.icon),
    })),
    { type: 'divider' },
    {
      key: 'custom-emoji',
      label: '✏️ Custom icon / emoji...',
      onClick: () => {
        const icon = window.prompt('Enter custom list bullet icon or emoji (e.g. 🚀, ▶, ★)');
        if (icon?.trim()) {
          const clean = icon.trim().slice(0, 4);
          restoreSelection();
          let ul = selectedElementRef.current?.closest('ul') as HTMLUListElement | null;
          if (!ul) {
            document.execCommand('insertUnorderedList', false);
            const sel = window.getSelection();
            const node = sel?.anchorNode instanceof HTMLElement ? sel.anchorNode : sel?.anchorNode?.parentElement;
            ul = node?.closest('ul') as HTMLUListElement | null;
          }
          if (ul) {
            ul.style.listStyleType = `'${clean}  '`;
            ul.removeAttribute('data-list-icon');
            commitFromDom();
          }
        }
      },
    },
  ];

  const zIndexMenu: MenuProps['items'] = [
    { key: 'top', label: '⬆️ Move Top (Front Layer)', onClick: () => handleZIndexAction('top') },
    { key: 'up', label: '🔼 Bring Forward (+1)', onClick: () => handleZIndexAction('up') },
    { key: 'down', label: '🔽 Send Backward (-1)', onClick: () => handleZIndexAction('down') },
    { key: 'bottom', label: '⬇️ Bottom Layer (Send to Back)', onClick: () => handleZIndexAction('bottom') },
  ];

  const spacingMenu: MenuProps['items'] = [
    { key: 'm0', label: 'Margin: 0px', onClick: () => applyInlineStyleToSelectionOrBlock({ margin: '0px' }) },
    { key: 'm8', label: 'Margin: 8px', onClick: () => applyInlineStyleToSelectionOrBlock({ margin: '8px' }) },
    { key: 'm16', label: 'Margin: 16px', onClick: () => applyInlineStyleToSelectionOrBlock({ margin: '16px' }) },
    { key: 'm24', label: 'Margin: 24px', onClick: () => applyInlineStyleToSelectionOrBlock({ margin: '24px' }) },
    { type: 'divider' },
    { key: 'c1', label: 'Columns: 1 Column', onClick: () => applyInlineStyleToSelectionOrBlock({ 'column-count': '1' }) },
    { key: 'c2', label: 'Columns: 2 Columns', onClick: () => applyInlineStyleToSelectionOrBlock({ 'column-count': '2', 'column-gap': '20px' }) },
    { key: 'c3', label: 'Columns: 3 Columns', onClick: () => applyInlineStyleToSelectionOrBlock({ 'column-count': '3', 'column-gap': '18px' }) },
  ];

  const wordCount = useMemo(() => {
    const plain = value.replace(/<[^>]+>/g, ' ').trim();
    return plain ? plain.split(/\s+/).length : 0;
  }, [value]);

  const borderCol = isDark ? '#232632' : '#e5e7eb';
  const chromeBg = isDark ? '#14161d' : '#f8fafc';

  return (
    <div
      className={`flex flex-col ${
        fullscreen
          ? 'fixed inset-0 z-[1200] shadow-2xl'
          : 'h-full'
      }`}
      style={{
        backgroundColor: isDark ? '#0d0e12' : '#ffffff',
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          setFindReplaceOpen(true);
        }
      }}
    >
      {contextHolder}

      {/* TinyMCE-style Menubar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 border-b text-xs"
        style={{ borderColor: borderCol, backgroundColor: chromeBg }}
      >
        <div className="flex flex-wrap items-center gap-0.5">
          <Dropdown menu={{ items: fileMenu }} trigger={['click']}>
            <Button size="small" type="text">File</Button>
          </Dropdown>
          <Dropdown menu={{ items: editMenu }} trigger={['click']}>
            <Button size="small" type="text">Edit</Button>
          </Dropdown>
          <Dropdown menu={{ items: viewMenu }} trigger={['click']}>
            <Button size="small" type="text">View</Button>
          </Dropdown>
          <Dropdown menu={{ items: insertMenu }} trigger={['click']}>
            <Button size="small" type="text">Insert</Button>
          </Dropdown>
          <Dropdown menu={{ items: formatMenu }} trigger={['click']}>
            <Button size="small" type="text">Format</Button>
          </Dropdown>
          <Dropdown menu={{ items: tableMenu }} trigger={['click']}>
            <Button size="small" type="text">Table</Button>
          </Dropdown>
          <Dropdown menu={{ items: layoutMenu }} trigger={['click']}>
            <Button size="small" type="text">Layout</Button>
          </Dropdown>
          <Button size="small" type="text" onClick={() => setHelpModalOpen(true)}>
            Help
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Segmented
            size="small"
            value={mode}
            onChange={(val) => setMode(val as 'rich' | 'source')}
            options={[
              { label: 'Rich', value: 'rich' },
              { label: '<> HTML', value: 'source' },
            ]}
          />
          <Tooltip title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen HTML Editor'}>
            <Button size="small" type="text" onClick={() => setFullscreen((p) => !p)} aria-label="Toggle fullscreen">
              {fullscreen ? '🗗' : '⛶'}
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* TinyMCE-style Formatting Toolbar */}
      <div
        className="flex flex-wrap items-center gap-1 px-2 py-1.5 border-b"
        style={{ borderColor: borderCol, backgroundColor: chromeBg }}
      >
        <Tooltip title="Undo"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('undo')} aria-label="Undo">↩</Button></Tooltip>
        <Tooltip title="Redo"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('redo')} aria-label="Redo">↪</Button></Tooltip>

        <span className="opacity-25 px-0.5">|</span>

        <Select
          size="small"
          disabled={mode !== 'rich'}
          value={activeBlock}
          onChange={handleFormatBlock}
          style={{ width: 132 }}
          options={BLOCK_OPTIONS}
          aria-label="Block format"
        />

        <Select
          size="small"
          disabled={mode !== 'rich'}
          defaultValue=""
          onChange={(font) => {
            if (font) applyInlineStyleToSelectionOrBlock({ 'font-family': font });
          }}
          style={{ width: 112 }}
          options={FONT_FAMILIES}
          aria-label="Font family"
        />

        <Select
          size="small"
          disabled={mode !== 'rich'}
          placeholder="Size"
          onChange={(sz: string) => applyInlineStyleToSelectionOrBlock({ 'font-size': sz })}
          style={{ width: 72 }}
          options={FONT_SIZES.map((s) => ({ value: s, label: s }))}
          aria-label="Font size"
        />

        <span className="opacity-25 px-0.5">|</span>

        <Tooltip title="Bold (Ctrl+B)"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('bold')}><strong>B</strong></Button></Tooltip>
        <Tooltip title="Strong tag (<strong>)"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={handleInsertStrong}><strong>S+</strong></Button></Tooltip>
        <Tooltip title="Italic (Ctrl+I)"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('italic')}><em>I</em></Button></Tooltip>
        <Tooltip title="Underline (Ctrl+U)"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('underline')}><u>U</u></Button></Tooltip>
        <Tooltip title="Strikethrough"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('strikeThrough')}><s>S</s></Button></Tooltip>

        <span className="opacity-25 px-0.5">|</span>

        <Popover
          open={fontColorOpen}
          onOpenChange={(open) => {
            if (open) captureSelection();
            setFontColorOpen(open);
          }}
          trigger="click"
          title="Font Colour"
          content={
            <div className="space-y-2.5 w-[228px]">
              <div className="grid grid-cols-9 gap-1">
                {HTML_FONT_COLOR_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    aria-label={`Set font color ${hex}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      applyColorStyle('color', hex);
                      setFontColorOpen(false);
                    }}
                    className="w-5 h-5 rounded-sm border cursor-pointer transition-transform hover:scale-110"
                    style={{
                      backgroundColor: hex,
                      borderColor: textColor.toLowerCase() === hex.toLowerCase() ? '#1677ff' : borderCol,
                      boxShadow: textColor.toLowerCase() === hex.toLowerCase() ? '0 0 0 1px #1677ff' : 'none',
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: borderCol }}>
                <div className="flex items-center gap-1.5 text-xs">
                  <span>Custom:</span>
                  <ColorPicker
                    size="small"
                    value={textColor}
                    onChange={(c) => {
                      applyColorStyle('color', c.toHexString());
                    }}
                  />
                </div>
                <Button
                  size="small"
                  type="text"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applyColorStyle('color', null);
                    setFontColorOpen(false);
                  }}
                >
                  Reset
                </Button>
              </div>
            </div>
          }
        >
          <Tooltip title="Font Colour (Click for palette)">
            <Button
              size="small"
              type="text"
              disabled={mode !== 'rich'}
              onMouseDown={(e) => e.preventDefault()}
              aria-label="Font colour"
            >
              <span className="inline-flex flex-col items-center leading-none">
                <strong className="text-[13px]">A</strong>
                <span
                  aria-hidden="true"
                  style={{ width: 14, height: 3, borderRadius: 1, backgroundColor: textColor }}
                />
              </span>
            </Button>
          </Tooltip>
        </Popover>

        <Popover
          open={bgColorOpen}
          onOpenChange={(open) => {
            if (open) captureSelection();
            setBgColorOpen(open);
          }}
          trigger="click"
          title="Background / Highlight Colour"
          content={
            <div className="space-y-2.5 w-[228px]">
              <div className="grid grid-cols-6 gap-1.5">
                {HTML_BG_COLOR_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    aria-label={`Set background color ${hex}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      applyColorStyle('background-color', hex);
                      setBgColorOpen(false);
                    }}
                    className="w-7 h-5 rounded-sm border cursor-pointer transition-transform hover:scale-110"
                    style={{
                      backgroundColor: hex,
                      borderColor: bgColor.toLowerCase() === hex.toLowerCase() ? '#1677ff' : borderCol,
                      boxShadow: bgColor.toLowerCase() === hex.toLowerCase() ? '0 0 0 1px #1677ff' : 'none',
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: borderCol }}>
                <div className="flex items-center gap-1.5 text-xs">
                  <span>Custom:</span>
                  <ColorPicker
                    size="small"
                    value={bgColor}
                    onChange={(c) => {
                      applyColorStyle('background-color', c.toHexString());
                    }}
                  />
                </div>
                <Button
                  size="small"
                  type="text"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applyColorStyle('background-color', null);
                    setBgColorOpen(false);
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>
          }
        >
          <Tooltip title="Background / Highlight Colour (Click for palette)">
            <Button
              size="small"
              type="text"
              disabled={mode !== 'rich'}
              onMouseDown={(e) => e.preventDefault()}
              aria-label="Background colour"
            >
              <span className="inline-flex flex-col items-center leading-none">
                <span className="text-[12px]">🖍</span>
                <span
                  aria-hidden="true"
                  style={{ width: 14, height: 3, borderRadius: 1, backgroundColor: bgColor }}
                />
              </span>
            </Button>
          </Tooltip>
        </Popover>
        <Tooltip title="CSS Styling, Gradients & Animations Studio">
          <Button
            size="small"
            type="text"
            disabled={mode !== 'rich'}
            onClick={() => {
              captureSelection();
              setCssStudioOpen(true);
            }}
          >
            ✨ Style/Anim
          </Button>
        </Tooltip>

        <span className="opacity-25 px-0.5">|</span>

        <Tooltip title="Align Left"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('justifyLeft')} aria-label="Align left">⫷</Button></Tooltip>
        <Tooltip title="Align Center"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('justifyCenter')} aria-label="Align center">⫶</Button></Tooltip>
        <Tooltip title="Align Right"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('justifyRight')} aria-label="Align right">⫸</Button></Tooltip>
        <Tooltip title="Justify"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('justifyFull')} aria-label="Justify">☰</Button></Tooltip>
        <Tooltip title="Vertical Align Top"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => handleVerticalAlign('top')} aria-label="Vertical align top">⤒</Button></Tooltip>
        <Tooltip title="Vertical Align Middle"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => handleVerticalAlign('middle')} aria-label="Vertical align middle">⇕</Button></Tooltip>
        <Tooltip title="Vertical Align Bottom"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => handleVerticalAlign('bottom')} aria-label="Vertical align bottom">⤓</Button></Tooltip>

        <Dropdown menu={{ items: spacingMenu }} trigger={['click']} disabled={mode !== 'rich'}>
          <Button size="small" type="text">▥ Margin/Cols</Button>
        </Dropdown>

        <Dropdown menu={{ items: zIndexMenu }} trigger={['click']} disabled={mode !== 'rich'}>
          <Button size="small" type="text">🪜 Layer{activeZIndex !== null ? ` (${activeZIndex})` : ''}</Button>
        </Dropdown>

        <span className="opacity-25 px-0.5">|</span>

        <Tooltip title="Bullet List (<ul><li>)"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('insertUnorderedList')}>• List</Button></Tooltip>
        <Dropdown menu={{ items: customListMenu }} trigger={['click']} disabled={mode !== 'rich'}>
          <Button size="small" type="text">✅ Icon List ▾</Button>
        </Dropdown>
        <Tooltip title="Numbered List"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('insertOrderedList')}>1. List</Button></Tooltip>
        <Tooltip title="Definition List (<dl><dt><dd>)"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={handleInsertDefinitionList}>dl/dt/dd</Button></Tooltip>
        <Tooltip title="Blockquote"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('formatBlock', '<blockquote>')}>❝</Button></Tooltip>
        <Tooltip title="Insert Marquee (<marquee>)"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => setMarqueeModalOpen(true)}>📜 Marquee</Button></Tooltip>

        <span className="opacity-25 px-0.5">|</span>

        <Popover
          open={tableGridOpen}
          onOpenChange={setTableGridOpen}
          trigger="click"
          title="Insert Table"
          content={
            <div className="space-y-2">
              <div className="text-xs opacity-75">
                {tableHover.r} × {tableHover.c} Table
              </div>
              <div className="grid grid-cols-6 gap-1">
                {Array.from({ length: 36 }, (_, idx) => {
                  const r = Math.floor(idx / 6) + 1;
                  const c = (idx % 6) + 1;
                  const active = r <= tableHover.r && c <= tableHover.c;
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onMouseEnter={() => setTableHover({ r, c })}
                      onClick={() => {
                        insertHtmlAtCursor(buildTableHtml(r, c));
                        setTableGridOpen(false);
                      }}
                      className="w-4 h-4 rounded-xs border cursor-pointer"
                      style={{
                        borderColor: active ? '#1677ff' : borderCol,
                        backgroundColor: active ? 'rgba(22,119,255,0.28)' : 'transparent',
                      }}
                      aria-label={`Insert ${r} by ${c} table`}
                    />
                  );
                })}
              </div>
            </div>
          }
        >
          <Button size="small" type="text" disabled={mode !== 'rich'}>⊞ Table</Button>
        </Popover>

        <Tooltip title="Insert Image"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => setMediaModalState({ open: true, tab: 'image' })}>🖼️</Button></Tooltip>
        <Tooltip title="Insert Video"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => setMediaModalState({ open: true, tab: 'video' })}>🎬</Button></Tooltip>
        <Tooltip title="Insert Audio"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => setMediaModalState({ open: true, tab: 'audio' })}>🔊</Button></Tooltip>
        <Tooltip title="Page Layouts & Semantic Regions (header, nav, main, aside, footer)">
          <Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => setLayoutModalOpen(true)}>🧩 Layout</Button>
        </Tooltip>
        <Tooltip title="Clear Formatting"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('removeFormat')}>🧹</Button></Tooltip>
      </div>

      {/* Main Editable Canvas */}
      {mode === 'rich' ? (
        <div
          ref={editableRef}
          contentEditable
          suppressContentEditableWarning
          onMouseUp={captureSelection}
          onKeyUp={captureSelection}
          onFocus={captureSelection}
          onInput={() => {
            commitFromDom();
            captureSelection();
          }}
          className={`flex-1 p-3 outline-none sd-prose mac-scroll ${showBlocks ? 'sd-show-blocks' : ''}`}
          style={{ minHeight: 260 }}
          aria-label="Rich HTML Document Editor"
        />
      ) : (
        <TextArea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          variant="borderless"
          placeholder="<h2>Document Title</h2><p>Write HTML document content...</p>"
          className="flex-1 resize-none font-mono text-sm mac-scroll"
          style={{ minHeight: 260, padding: 12, backgroundColor: 'transparent' }}
          aria-label="HTML Source Editor"
        />
      )}

      {/* TinyMCE-style Bottom Status Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 border-t text-xs"
        style={{ borderColor: borderCol, backgroundColor: chromeBg }}
      >
        <div className="font-mono opacity-75 truncate max-w-[60%]">
          {domPath.join(' › ')}
          {activeZIndex !== null ? ` [z:${activeZIndex}]` : ''}
        </div>
        <div className="opacity-70 tabular-nums">
          {wordCount} words · {value.length} chars · Ctrl+F Find
        </div>
      </div>

      {/* Editor Modals */}
      <FindReplaceModal
        open={findReplaceOpen}
        onClose={() => setFindReplaceOpen(false)}
        onReplaceAll={handleFindReplaceAll}
      />

      <CssStyleStudioModal
        open={cssStudioOpen}
        onClose={() => setCssStudioOpen(false)}
        onApply={handleApplyCssStudio}
      />

      <InsertMediaModal
        open={mediaModalState.open}
        initialTab={mediaModalState.tab}
        onClose={() => setMediaModalState((prev) => ({ ...prev, open: false }))}
        onUploadFile={onUploadImage}
        onInsertHtml={insertHtmlAtCursor}
      />

      <LayoutDesignerModal
        open={layoutModalOpen}
        onClose={() => setLayoutModalOpen(false)}
        onInsertHtml={insertHtmlAtCursor}
      />

      <InsertMarqueeModal
        open={marqueeModalOpen}
        onClose={() => setMarqueeModalOpen(false)}
        onInsertHtml={insertHtmlAtCursor}
      />

      <Modal
        open={helpModalOpen}
        onCancel={() => setHelpModalOpen(false)}
        footer={null}
        title="❔ Rich HTML Editor Shortcuts & Features"
      >
        <div className="text-xs space-y-2 pt-1">
          <div><strong>Ctrl/Cmd + B / I / U:</strong> Bold, Italic, Underline</div>
          <div><strong>Ctrl/Cmd + Z / Y:</strong> Undo / Redo</div>
          <div><strong>Ctrl/Cmd + F:</strong> Find &amp; Replace</div>
          <div><strong>✨ Style/Anim:</strong> Apply CSS font colour, background colour, gradients, animations, columns, margin, vertical align, and Z-index layering.</div>
          <div><strong>🪜 Layer (Z-Index):</strong> Move selected block or image to Top Layer, Forward (+1), Backward (-1), or Bottom Layer.</div>
          <div><strong>🧩 Layout:</strong> Insert semantic <code>&lt;header&gt;</code>, <code>&lt;nav&gt;</code>, <code>&lt;main&gt;</code>, <code>&lt;aside&gt;</code>, <code>&lt;footer&gt;</code> regions or multi-column page layouts.</div>
          <div><strong>⊞ Table &amp; ✅ Icon List:</strong> Hover-pick table grid dimensions, edit rows/columns/headers, or style lists with custom emoji/icons and <code>&lt;dl&gt;&lt;dt&gt;&lt;dd&gt;</code>.</div>
        </div>
      </Modal>
    </div>
  );
};

export const HtmlDisplay: React.FC<ContentDisplayProps> = ({ value, compact, resolvedAttachments }) => {
  const cleanHtml = useMemo(
    () => sanitizeRichHtml(value, resolvedAttachments),
    [value, resolvedAttachments],
  );

  if (!cleanHtml.trim()) {
    return <span className="opacity-60 text-xs">{compact ? '' : 'Empty HTML document'}</span>;
  }

  return (
    <div
      className={`sd-prose ${compact ? 'text-xs' : 'text-sm'}`}
      dangerouslySetInnerHTML={{ __html: cleanHtml }}
    />
  );
};

export const htmlPlugin: ContentPlugin = {
  id: 'html',
  mimeType: 'text/html',
  label: 'Rich HTML',
  icon: '🌐',
  description: 'TinyMCE-style Rich HTML document editor & sanitized HTML display',
  EditorComponent: HtmlEditor,
  DisplayComponent: HtmlDisplay,
};
