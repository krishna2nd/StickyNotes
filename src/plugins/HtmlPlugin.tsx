import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, Segmented, Tooltip } from 'antd';
import DOMPurify from 'dompurify';
import type { ContentDisplayProps, ContentEditorProps, ContentPlugin } from './contentTypes';

const { TextArea } = Input;

export const HtmlEditor: React.FC<ContentEditorProps> = ({ value, onChange, isDark }) => {
  const [mode, setMode] = useState<'rich' | 'source'>('rich');
  const editableRef = useRef<HTMLDivElement | null>(null);
  const lastExternalValue = useRef<string>(value);

  useEffect(() => {
    if (mode === 'rich' && editableRef.current && value !== lastExternalValue.current) {
      editableRef.current.innerHTML = DOMPurify.sanitize(value);
      lastExternalValue.current = value;
    }
  }, [value, mode]);

  useEffect(() => {
    if (mode === 'rich' && editableRef.current) {
      editableRef.current.innerHTML = DOMPurify.sanitize(value);
    }
  }, [mode]);

  const exec = (command: string, arg?: string) => {
    if (mode !== 'rich') return;
    editableRef.current?.focus();
    document.execCommand(command, false, arg);
    if (editableRef.current) {
      const next = DOMPurify.sanitize(editableRef.current.innerHTML);
      lastExternalValue.current = next;
      onChange(next);
    }
  };

  const handleLink = () => {
    const url = window.prompt('Enter link URL (https://...)');
    if (url) exec('createLink', url.trim());
  };

  const handleImage = () => {
    const url = window.prompt('Enter image URL (https://...)');
    if (url) {
      exec('insertHTML', `<img src="${url.trim()}" alt="Note image" referrerpolicy="no-referrer" />`);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 border-b"
        style={{
          borderColor: isDark ? '#232632' : '#e5e7eb',
          backgroundColor: isDark ? '#14161d' : '#fafafa',
        }}
      >
        <div className="flex flex-wrap items-center gap-1">
          <Tooltip title="Bold"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('bold')}><strong>B</strong></Button></Tooltip>
          <Tooltip title="Italic"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('italic')}><em>I</em></Button></Tooltip>
          <Tooltip title="Underline"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('underline')}><u>U</u></Button></Tooltip>
          <Tooltip title="Heading 2"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('formatBlock', '<h2>')}>H2</Button></Tooltip>
          <Tooltip title="Heading 3"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('formatBlock', '<h3>')}>H3</Button></Tooltip>
          <Tooltip title="Paragraph"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('formatBlock', '<p>')}>P</Button></Tooltip>
          <Tooltip title="Bullet List"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('insertUnorderedList')}>• List</Button></Tooltip>
          <Tooltip title="Numbered List"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('insertOrderedList')}>1. List</Button></Tooltip>
          <Tooltip title="Blockquote"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('formatBlock', '<blockquote>')}>❝</Button></Tooltip>
          <Tooltip title="Horizontal Rule"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('insertHorizontalRule')}>HR</Button></Tooltip>
          <Tooltip title="Insert Link"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={handleLink}>🔗</Button></Tooltip>
          <Tooltip title="Insert Web Image"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={handleImage}>🖼️</Button></Tooltip>
          <Tooltip title="Remove Formatting"><Button size="small" type="text" disabled={mode !== 'rich'} onClick={() => exec('removeFormat')}>🧹</Button></Tooltip>
        </div>

        <Segmented
          size="small"
          value={mode}
          onChange={(val) => setMode(val as 'rich' | 'source')}
          options={[
            { label: 'Rich', value: 'rich' },
            { label: 'HTML', value: 'source' },
          ]}
        />
      </div>

      {mode === 'rich' ? (
        <div
          ref={editableRef}
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => {
            const html = DOMPurify.sanitize((e.currentTarget as HTMLDivElement).innerHTML);
            lastExternalValue.current = html;
            onChange(html);
          }}
          className="flex-1 p-3 outline-none sd-prose mac-scroll"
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
        />
      )}
    </div>
  );
};

export const HtmlDisplay: React.FC<ContentDisplayProps> = ({ value, compact, resolvedAttachments }) => {
  const cleanHtml = useMemo(() => {
    let raw = value || '';
    if (resolvedAttachments) {
      raw = raw.replace(/attachment:\/\/([a-zA-Z0-9_-]+)/g, (_f, id: string) => resolvedAttachments[id] ?? '');
    }
    return DOMPurify.sanitize(raw, {
      ADD_ATTR: ['target', 'rel', 'referrerpolicy'],
    });
  }, [value, resolvedAttachments]);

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
  description: 'Rich HTML document editor & sanitized HTML display',
  EditorComponent: HtmlEditor,
  DisplayComponent: HtmlDisplay,
};
