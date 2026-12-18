import React, { useMemo, useRef, useState } from 'react';
import { Button, Input, Space, message } from 'antd';
import type { ContentDisplayProps, ContentEditorProps, ContentPlugin } from './contentTypes';

const { TextArea } = Input;

function extractImageUrls(text: string): string[] {
  const urls: string[] = [];
  const mdRegex = /!\[[^\]]*\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null = mdRegex.exec(text);
  while (match) {
    urls.push(match[1].trim());
    match = mdRegex.exec(text);
  }
  const lineUrls = text
    .split(/\s+/)
    .filter((token) => /^(https?:\/\/|attachment:\/\/|data:image\/)/i.test(token));
  for (const u of lineUrls) {
    if (!urls.includes(u)) urls.push(u);
  }
  return urls;
}

export const ImageEditor: React.FC<ContentEditorProps> = ({
  value,
  onChange,
  onUploadImage,
  isDark,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [msgApi, contextHolder] = message.useMessage();

  const handleUpload = async (file: File) => {
    if (!onUploadImage) return;
    try {
      const refUrl = await onUploadImage(file);
      const line = `![${file.name}](${refUrl})`;
      onChange(value ? `${value}\n${line}` : line);
      msgApi.success(`Attached ${file.name}`);
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Failed to attach image');
    }
  };

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    const line = `![Web media](${trimmed})`;
    onChange(value ? `${value}\n${line}` : line);
    setUrlInput('');
  };

  return (
    <div className="flex flex-col h-full">
      {contextHolder}
      <div
        className="flex flex-wrap items-center gap-2 px-3 py-2 border-b"
        style={{
          borderColor: isDark ? '#232632' : '#e5e7eb',
          backgroundColor: isDark ? '#14161d' : '#fafafa',
        }}
      >
        <Button size="small" onClick={() => fileRef.current?.click()}>
          📎 Upload Image (max 5 MB)
        </Button>
        <Space.Compact size="small" className="flex-1 min-w-[200px]">
          <Input
            placeholder="Paste web image URL (https://...)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onPressEnter={handleAddUrl}
          />
          <Button type="primary" onClick={handleAddUrl}>
            Add URL
          </Button>
        </Space.Compact>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void handleUpload(f);
          }}
        />
      </div>

      <TextArea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Image markdown entries or captions (e.g. ![Caption](https://...))"
        variant="borderless"
        className="flex-1 resize-none font-mono text-xs mac-scroll"
        style={{ minHeight: 220, padding: 12, backgroundColor: 'transparent' }}
      />
    </div>
  );
};

export const ImageDisplay: React.FC<ContentDisplayProps> = ({
  value,
  compact,
  resolvedAttachments,
}) => {
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const urls = useMemo(() => extractImageUrls(value), [value]);

  const resolvedUrls = useMemo(
    () =>
      urls.map((raw) => {
        if (raw.startsWith('attachment://')) {
          const id = raw.slice('attachment://'.length);
          return resolvedAttachments?.[id] ?? raw;
        }
        return raw;
      }),
    [urls, resolvedAttachments],
  );

  const captionText = useMemo(
    () =>
      value
        .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
        .replace(/https?:\/\/\S+/g, '')
        .trim(),
    [value],
  );

  return (
    <div className="flex flex-col gap-2">
      {resolvedUrls.length === 0 ? (
        <span className="text-xs opacity-65">No images embedded yet.</span>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {resolvedUrls.map((src, idx) =>
            brokenUrls[src] || src.startsWith('attachment://') ? (
              <div
                key={`${src}-${idx}`}
                className="rounded border border-black/10 dark:border-white/10 p-3 text-xs opacity-75 flex items-center gap-2"
              >
                <span>🖼️</span>
                <span className="truncate">
                  {src.startsWith('attachment://')
                    ? 'Loading local attachment...'
                    : 'Image unavailable offline'}
                </span>
              </div>
            ) : (
              <img
                key={`${src}-${idx}`}
                src={src}
                alt={`Note attachment ${idx + 1}`}
                referrerPolicy="no-referrer"
                onError={() => setBrokenUrls((prev) => ({ ...prev, [src]: true }))}
                className="w-full rounded border border-black/10 dark:border-white/10 object-contain"
                style={{ maxHeight: compact ? 155 : 360 }}
              />
            ),
          )}
        </div>
      )}
      {captionText && <div className="text-xs opacity-85 whitespace-pre-wrap">{captionText}</div>}
    </div>
  );
};

export const imagePlugin: ContentPlugin = {
  id: 'image',
  mimeType: 'image/*',
  label: 'Image / Media',
  icon: '🖼️',
  description: 'Local image attachments (5 MB) & online web image gallery',
  EditorComponent: ImageEditor,
  DisplayComponent: ImageDisplay,
};
