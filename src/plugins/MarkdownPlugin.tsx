import React, { useMemo, useRef } from 'react';
import { Button, Input, Space, Tooltip, message } from 'antd';
import Markdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import type { ContentEditorProps, ContentDisplayProps, ContentPlugin } from './contentTypes';

const { TextArea } = Input;

export const MarkdownEditor: React.FC<ContentEditorProps> = ({
  value,
  onChange,
  onUploadImage,
  isDark,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textAreaRef = useRef<{ resizableTextArea?: { textArea?: HTMLTextAreaElement } } | null>(null);
  const [msgApi, contextHolder] = message.useMessage();

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textAreaRef.current?.resizableTextArea?.textArea;
    if (!el) {
      onChange(`${value}${value && !value.endsWith('\n') ? '\n' : ''}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    setTimeout(() => {
      el.focus();
      const cursor = start + before.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const handlePromptMediaUrl = () => {
    const url = window.prompt('Enter image or media URL (https://...)');
    if (url && url.trim()) {
      insertSnippet(`\n![Embedded media](${url.trim()})\n`);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadImage) return;
    try {
      const refUrl = await onUploadImage(file);
      insertSnippet(`\n![${file.name}](${refUrl})\n`);
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Failed to attach image.');
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onUploadImage) return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    try {
      const refUrl = await onUploadImage(file);
      insertSnippet(`\n![Pasted image](${refUrl})\n`);
      msgApi.success('Image attached locally (IndexedDB).');
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Failed to paste image.');
    }
  };

  return (
    <div className="flex flex-col h-full">
      {contextHolder}
      <div
        className="flex flex-wrap items-center gap-1 px-2 py-1.5 border-b"
        style={{
          borderColor: isDark ? '#232632' : '#e5e7eb',
          backgroundColor: isDark ? '#14161d' : '#fafafa',
        }}
      >
        <Tooltip title="Bold"><Button size="small" type="text" onClick={() => insertSnippet('**', '**', 'bold')}><strong>B</strong></Button></Tooltip>
        <Tooltip title="Italic"><Button size="small" type="text" onClick={() => insertSnippet('*', '*', 'italic')}><em>I</em></Button></Tooltip>
        <Tooltip title="Strikethrough"><Button size="small" type="text" onClick={() => insertSnippet('~~', '~~', 'text')}><s>S</s></Button></Tooltip>
        <Tooltip title="Heading"><Button size="small" type="text" onClick={() => insertSnippet('\n### ', '', 'Heading')}>H3</Button></Tooltip>
        <Tooltip title="Divider"><Button size="small" type="text" onClick={() => insertSnippet('\n---\n')}>HR</Button></Tooltip>
        <Tooltip title="Quote"><Button size="small" type="text" onClick={() => insertSnippet('\n> ', '', 'Quote')}>❝</Button></Tooltip>
        <Tooltip title="Inline Code"><Button size="small" type="text" onClick={() => insertSnippet('`', '`', 'code')}>{'</>'}</Button></Tooltip>
        <Tooltip title="Code Block"><Button size="small" type="text" onClick={() => insertSnippet('\n```\n', '\n```\n', 'code')}>{'{ }'}</Button></Tooltip>
        <Tooltip title="Bullet List"><Button size="small" type="text" onClick={() => insertSnippet('\n- ', '', 'List item')}>• List</Button></Tooltip>
        <Tooltip title="Checklist"><Button size="small" type="text" onClick={() => insertSnippet('\n- [ ] ', '', 'Task item')}>☑ Task</Button></Tooltip>
        <Tooltip title="Table"><Button size="small" type="text" onClick={() => insertSnippet('\n| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |\n')}>⊞ Table</Button></Tooltip>
        <Tooltip title="Insert Link"><Button size="small" type="text" onClick={() => insertSnippet('[', '](https://example.com)', 'link text')}>🔗</Button></Tooltip>
        <Tooltip title="Attach Image (<= 5 MB)">
          <Button size="small" type="text" onClick={() => fileInputRef.current?.click()} aria-label="Attach image">
            🖼️
          </Button>
        </Tooltip>
        <Tooltip title="Embed Web Image / Media URL">
          <Button size="small" type="text" onClick={handlePromptMediaUrl} aria-label="Embed web media URL">
            🌐
          </Button>
        </Tooltip>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      <TextArea
        ref={textAreaRef as never}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onPaste={handlePaste}
        placeholder="Write Markdown notes, checklists (- [ ] task), or paste an image (max 5 MB)..."
        variant="borderless"
        className="flex-1 resize-none font-mono text-sm mac-scroll"
        style={{
          minHeight: '100%',
          padding: '12px',
          backgroundColor: 'transparent',
        }}
      />
      <Space
        className="px-3 py-1.5 text-xs border-t"
        style={{
          borderColor: isDark ? '#232632' : '#e5e7eb',
          opacity: 0.72,
        }}
      >
        <span>🖼️ Paste or upload images locally (max 5 MB)</span>
        <span>·</span>
        <span>🌐 Web media links load when online</span>
      </Space>
    </div>
  );
};

export const MarkdownDisplay: React.FC<ContentDisplayProps> = ({
  value,
  compact,
  resolvedAttachments,
  onToggleChecklist,
}) => {
  const renderedContent = useMemo(() => {
    if (!resolvedAttachments) return value;
    return value.replace(/attachment:\/\/([a-zA-Z0-9_-]+)/g, (_full, id: string) => {
      return resolvedAttachments[id] ?? '';
    });
  }, [value, resolvedAttachments]);

  let checkboxIndex = -1;

  return (
    <div className={`sd-prose ${compact ? 'text-xs' : 'text-sm'}`}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{
          input(props) {
            if (props.type === 'checkbox') {
              checkboxIndex += 1;
              const idx = checkboxIndex;
              return (
                <input
                  type="checkbox"
                  checked={Boolean(props.checked)}
                  onChange={() => onToggleChecklist?.(idx)}
                  onClick={(e) => e.stopPropagation()}
                  style={{ marginRight: 6, cursor: onToggleChecklist ? 'pointer' : 'default' }}
                />
              );
            }
            return <input {...props} />;
          },
          img(props) {
            return (
              <img
                src={props.src}
                alt={props.alt || 'Embedded note image'}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="max-w-full rounded border border-black/10 dark:border-white/10"
                style={{ maxHeight: compact ? 150 : 380, objectFit: 'contain' }}
              />
            );
          },
          a(props) {
            return (
              <a
                href={props.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                {props.children}
              </a>
            );
          },
        }}
      >
        {renderedContent || (compact ? '' : '*Empty note*')}
      </Markdown>
    </div>
  );
};

export const markdownPlugin: ContentPlugin = {
  id: 'markdown',
  mimeType: 'text/markdown',
  label: 'Markdown',
  icon: '📝',
  description: 'Markdown with checklists, tables, embedded images & live preview',
  EditorComponent: MarkdownEditor,
  DisplayComponent: MarkdownDisplay,
};
