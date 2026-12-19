import React, { useState } from 'react';
import {
  Button,
  ColorPicker,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Switch,
  Tabs,
} from 'antd';
import {
  HTML_BG_COLOR_PRESETS,
  HTML_FONT_COLOR_PRESETS,
} from '../../utils/color';
import {
  HTML_ANIMATIONS,
  HTML_GRADIENT_PRESETS,
  LAYOUT_PRESETS,
  escapeHtmlAttr,
} from '../../utils/htmlSanitizer';

export interface FindReplaceModalProps {
  open: boolean;
  onClose: () => void;
  onReplaceAll: (findText: string, replaceText: string, caseSensitive: boolean) => number;
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({
  open,
  onClose,
  onReplaceAll,
}) => {
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="🔍 Find and Replace"
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button
            type="primary"
            disabled={!findText}
            onClick={() => {
              const count = onReplaceAll(findText, replaceText, caseSensitive);
              setStatusMsg(count > 0 ? `Replaced ${count} match(es).` : 'No matches found.');
            }}
          >
            Replace All
          </Button>
        </div>
      }
    >
      <div className="space-y-3 pt-2">
        <div>
          <div className="text-xs font-medium mb-1">Find</div>
          <Input
            value={findText}
            onChange={(e) => {
              setFindText(e.target.value);
              setStatusMsg(null);
            }}
            placeholder="Text to find..."
          />
        </div>
        <div>
          <div className="text-xs font-medium mb-1">Replace with</div>
          <Input
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replacement text..."
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs">Case sensitive</span>
          <Switch size="small" checked={caseSensitive} onChange={setCaseSensitive} />
        </div>
        {statusMsg && <div className="text-xs text-blue-500">{statusMsg}</div>}
      </div>
    </Modal>
  );
};

export interface CssStudioApplyPayload {
  textColor: string;
  bgColor: string;
  gradientMode: 'none' | 'text' | 'background';
  gradientCss: string;
  animationClass: string;
  fontSizePx: number | null;
  textAlign: '' | 'left' | 'center' | 'right' | 'justify';
  verticalAlign: '' | 'top' | 'middle' | 'bottom';
  marginPx: number | null;
  paddingPx: number | null;
  columns: number | null;
  zIndex: number | null;
  customCss: string;
}

interface CssStyleStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialStyle?: Partial<CssStudioApplyPayload>;
  onApply: (payload: CssStudioApplyPayload) => void;
}

export const CssStyleStudioModal: React.FC<CssStyleStudioModalProps> = ({
  open,
  onClose,
  onApply,
}) => {
  const [textColor, setTextColor] = useState('#1677ff');
  const [useTextColor, setUseTextColor] = useState(false);
  const [bgColor, setBgColor] = useState('#fef08a');
  const [useBgColor, setUseBgColor] = useState(false);
  const [gradientMode, setGradientMode] = useState<'none' | 'text' | 'background'>('none');
  const [gradientCss, setGradientCss] = useState(HTML_GRADIENT_PRESETS[0].css);
  const [animationClass, setAnimationClass] = useState('');
  const [fontSizePx, setFontSizePx] = useState<number | null>(null);
  const [textAlign, setTextAlign] = useState<'' | 'left' | 'center' | 'right' | 'justify'>('');
  const [verticalAlign, setVerticalAlign] = useState<'' | 'top' | 'middle' | 'bottom'>('');
  const [marginPx, setMarginPx] = useState<number | null>(null);
  const [paddingPx, setPaddingPx] = useState<number | null>(null);
  const [columns, setColumns] = useState<number | null>(null);
  const [zIndex, setZIndex] = useState<number | null>(null);
  const [customCss, setCustomCss] = useState('');

  const previewStyle: React.CSSProperties = {
    ...(useTextColor ? { color: textColor } : {}),
    ...(useBgColor ? { backgroundColor: bgColor } : {}),
    ...(gradientMode === 'background' ? { background: gradientCss, color: '#ffffff' } : {}),
    ...(gradientMode === 'text'
      ? {
          background: gradientCss,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }
      : {}),
    ...(fontSizePx ? { fontSize: `${fontSizePx}px` } : {}),
    ...(textAlign ? { textAlign } : {}),
    ...(verticalAlign ? { verticalAlign } : {}),
    ...(marginPx !== null ? { margin: `${marginPx}px` } : {}),
    ...(paddingPx !== null ? { padding: `${paddingPx}px` } : {}),
    ...(columns && columns > 1 ? { columnCount: columns, columnGap: '16px' } : {}),
    ...(zIndex !== null ? { position: 'relative', zIndex } : {}),
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={680}
      title="✨ CSS Styling, Gradient & Animation Studio"
      okText="Apply to Selection / Block"
      onOk={() => {
        onApply({
          textColor: useTextColor ? textColor : '',
          bgColor: useBgColor ? bgColor : '',
          gradientMode,
          gradientCss,
          animationClass,
          fontSizePx,
          textAlign,
          verticalAlign,
          marginPx,
          paddingPx,
          columns,
          zIndex,
          customCss,
        });
        onClose();
      }}
    >
      <div className="space-y-4 pt-2">
        <div className="p-3 rounded border border-black/10 dark:border-white/10">
          <div className="text-xs opacity-60 mb-1">Live Preview</div>
          <div className={animationClass} style={previewStyle}>
            Styled Sample Heading &amp; Paragraph Content
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex items-center justify-between border rounded px-2.5 py-2 border-black/10 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Switch size="small" checked={useTextColor} onChange={setUseTextColor} />
              <span className="text-xs font-medium">Font Colour</span>
            </div>
            <ColorPicker
              size="small"
              value={textColor}
              presets={[{ label: 'Font Colours', colors: HTML_FONT_COLOR_PRESETS }]}
              onChange={(c) => {
                setTextColor(c.toHexString());
                setUseTextColor(true);
              }}
            />
          </div>

          <div className="flex items-center justify-between border rounded px-2.5 py-2 border-black/10 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Switch size="small" checked={useBgColor} onChange={setUseBgColor} />
              <span className="text-xs font-medium">Background Colour</span>
            </div>
            <ColorPicker
              size="small"
              value={bgColor}
              presets={[{ label: 'Background / Highlight', colors: HTML_BG_COLOR_PRESETS }]}
              onChange={(c) => {
                setBgColor(c.toHexString());
                setUseBgColor(true);
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="text-xs font-medium">Gradient Style</div>
            <Radio.Group
              size="small"
              value={gradientMode}
              onChange={(e) => setGradientMode(e.target.value as 'none' | 'text' | 'background')}
            >
              <Radio.Button value="none">None</Radio.Button>
              <Radio.Button value="text">Text Gradient</Radio.Button>
              <Radio.Button value="background">Box Gradient</Radio.Button>
            </Radio.Group>
            {gradientMode !== 'none' && (
              <Select
                size="small"
                className="w-full"
                value={gradientCss}
                onChange={setGradientCss}
                options={HTML_GRADIENT_PRESETS.map((g) => ({
                  value: g.css,
                  label: g.label,
                }))}
              />
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium">CSS Animation</div>
            <Select
              size="small"
              className="w-full"
              value={animationClass}
              onChange={setAnimationClass}
              options={HTML_ANIMATIONS.map((a) => ({
                value: a.className,
                label: `${a.label} — ${a.description}`,
              }))}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div>
            <div className="text-xs opacity-75 mb-1">Font Size (px)</div>
            <InputNumber
              size="small"
              min={10}
              max={72}
              value={fontSizePx}
              onChange={(v) => setFontSizePx(v)}
              className="w-full"
              placeholder="Default"
            />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Columns</div>
            <InputNumber
              size="small"
              min={1}
              max={4}
              value={columns}
              onChange={(v) => setColumns(v)}
              className="w-full"
              placeholder="1"
            />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Margin (px)</div>
            <InputNumber
              size="small"
              min={0}
              max={80}
              value={marginPx}
              onChange={(v) => setMarginPx(v)}
              className="w-full"
              placeholder="Auto"
            />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Padding (px)</div>
            <InputNumber
              size="small"
              min={0}
              max={80}
              value={paddingPx}
              onChange={(v) => setPaddingPx(v)}
              className="w-full"
              placeholder="Auto"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-xs opacity-75 mb-1">Text Align</div>
            <Select
              size="small"
              className="w-full"
              value={textAlign}
              onChange={setTextAlign}
              options={[
                { value: '', label: 'Inherit' },
                { value: 'left', label: 'Left' },
                { value: 'center', label: 'Center' },
                { value: 'right', label: 'Right' },
                { value: 'justify', label: 'Justify' },
              ]}
            />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Vertical Align</div>
            <Select
              size="small"
              className="w-full"
              value={verticalAlign}
              onChange={setVerticalAlign}
              options={[
                { value: '', label: 'Default' },
                { value: 'top', label: 'Top' },
                { value: 'middle', label: 'Middle' },
                { value: 'bottom', label: 'Bottom' },
              ]}
            />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Z-Index Layer</div>
            <InputNumber
              size="small"
              min={-10}
              max={100}
              value={zIndex}
              onChange={(v) => setZIndex(v)}
              className="w-full"
              placeholder="0"
            />
          </div>
        </div>

        <div>
          <div className="text-xs opacity-75 mb-1">Extra Inline CSS Declarations (optional)</div>
          <Input
            size="small"
            value={customCss}
            onChange={(e) => setCustomCss(e.target.value)}
            placeholder="e.g. border-radius: 10px; letter-spacing: 0.04em; box-shadow: 0 4px 12px rgba(0,0,0,0.15);"
            className="font-mono text-xs"
          />
        </div>
      </div>
    </Modal>
  );
};

interface InsertMediaModalProps {
  open: boolean;
  initialTab: 'image' | 'video' | 'audio';
  onClose: () => void;
  onUploadFile?: (file: File) => Promise<string>;
  onInsertHtml: (html: string) => void;
}

export const InsertMediaModal: React.FC<InsertMediaModalProps> = ({
  open,
  initialTab,
  onClose,
  onUploadFile,
  onInsertHtml,
}) => {
  const [tab, setTab] = useState<'image' | 'video' | 'audio'>(initialTab);
  const [url, setUrl] = useState('');
  const [altText, setAltText] = useState('');
  const [width, setWidth] = useState('100%');
  const [align, setAlign] = useState<'none' | 'left' | 'center' | 'right'>('center');
  const [uploading, setUploading] = useState(false);

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  const handleLocalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadFile) return;
    setUploading(true);
    try {
      const ref = await onUploadFile(file);
      setUrl(ref);
      if (!altText) setAltText(file.name);
    } finally {
      setUploading(false);
    }
  };

  const handleConfirm = () => {
    const cleanUrl = escapeHtmlAttr(url.trim());
    if (!cleanUrl) return;
    const alignStyle =
      align === 'left'
        ? 'float: left; margin: 0 12px 8px 0;'
        : align === 'right'
          ? 'float: right; margin: 0 0 8px 12px;'
          : align === 'center'
            ? 'display: block; margin: 8px auto;'
            : 'margin: 6px 0;';

    if (tab === 'image') {
      onInsertHtml(
        `<img src="${cleanUrl}" alt="${escapeHtmlAttr(altText || 'Image')}" referrerpolicy="no-referrer" style="max-width: 100%; width: ${escapeHtmlAttr(width || 'auto')}; border-radius: 6px; ${alignStyle}" />`,
      );
    } else if (tab === 'video') {
      onInsertHtml(
        `<video controls src="${cleanUrl}" style="max-width: 100%; width: ${escapeHtmlAttr(width || '100%')}; border-radius: 8px; ${alignStyle}"></video><p></p>`,
      );
    } else {
      onInsertHtml(
        `<audio controls src="${cleanUrl}" style="width: ${escapeHtmlAttr(width || '100%')}; ${alignStyle}"></audio><p></p>`,
      );
    }
    setUrl('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="🎞️ Insert Media Component"
      okText={`Insert ${tab.charAt(0).toUpperCase() + tab.slice(1)}`}
      okButtonProps={{ disabled: !url.trim(), loading: uploading }}
      onOk={handleConfirm}
    >
      <Tabs
        activeKey={tab}
        onChange={(k) => setTab(k as 'image' | 'video' | 'audio')}
        items={[
          { key: 'image', label: '🖼️ Image' },
          { key: 'video', label: '🎬 Video' },
          { key: 'audio', label: '🔊 Audio' },
        ]}
      />
      <div className="space-y-3">
        <div>
          <div className="text-xs font-medium mb-1">Source URL (or upload local file below)</div>
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={
              tab === 'image'
                ? 'https://example.com/photo.png'
                : tab === 'video'
                  ? 'https://example.com/clip.mp4'
                  : 'https://example.com/track.mp3'
            }
          />
        </div>
        {onUploadFile && (
          <div>
            <label className="text-xs underline cursor-pointer">
              📎 Or choose a local {tab} file (stored in IndexedDB, max 5 MB)
              <input
                type="file"
                accept={tab === 'image' ? 'image/*' : tab === 'video' ? 'video/*' : 'audio/*'}
                className="hidden"
                onChange={handleLocalUpload}
              />
            </label>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-xs opacity-75 mb-1">Width (CSS)</div>
            <Input size="small" value={width} onChange={(e) => setWidth(e.target.value)} placeholder="100% or 320px" />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Alignment</div>
            <Select
              size="small"
              className="w-full"
              value={align}
              onChange={setAlign}
              options={[
                { value: 'center', label: 'Center' },
                { value: 'left', label: 'Float Left' },
                { value: 'right', label: 'Float Right' },
                { value: 'none', label: 'Inline' },
              ]}
            />
          </div>
        </div>
        {tab === 'image' && (
          <div>
            <div className="text-xs opacity-75 mb-1">Alt Description</div>
            <Input size="small" value={altText} onChange={(e) => setAltText(e.target.value)} placeholder="Describe image" />
          </div>
        )}
      </div>
    </Modal>
  );
};

interface LayoutDesignerModalProps {
  open: boolean;
  onClose: () => void;
  onInsertHtml: (html: string) => void;
}

export const LayoutDesignerModal: React.FC<LayoutDesignerModalProps> = ({
  open,
  onClose,
  onInsertHtml,
}) => {
  const insertRegion = (tag: 'header' | 'nav' | 'main' | 'aside' | 'footer') => {
    const labels: Record<typeof tag, string> = {
      header: '<header style="padding: 12px 16px; border-radius: 8px; border: 1px solid rgba(127,127,127,0.25); margin: 6px 0;"><h2 style="margin: 0;">Header Section</h2></header><p></p>',
      nav: '<nav style="display: flex; flex-wrap: wrap; gap: 12px; padding: 8px 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25); margin: 6px 0;"><strong>Nav:</strong> <a href="#section-1">Link 1</a> <a href="#section-2">Link 2</a></nav><p></p>',
      main: '<main style="padding: 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25); margin: 6px 0;"><h3>Content Area</h3><p>Primary body content...</p></main><p></p>',
      aside: '<aside style="padding: 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25); background: rgba(127,127,127,0.06); margin: 6px 0;"><h4>Aside Callout</h4><p>Sidebar notes or summary...</p></aside><p></p>',
      footer: '<footer style="padding: 8px 12px; border-top: 1px solid rgba(127,127,127,0.25); margin: 8px 0; font-size: 0.9em; opacity: 0.85;">Footer — Copyright / Notes</footer><p></p>',
    };
    onInsertHtml(labels[tag]);
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={660}
      title="🧩 Layout Design & Semantic Regions"
    >
      <div className="space-y-4 pt-2">
        <div>
          <div className="text-xs font-semibold opacity-80 mb-2">
            Insert Individual Semantic Region
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="small" onClick={() => insertRegion('header')}>&lt;header&gt; Header</Button>
            <Button size="small" onClick={() => insertRegion('nav')}>&lt;nav&gt; Navigation</Button>
            <Button size="small" onClick={() => insertRegion('main')}>&lt;main&gt; Content</Button>
            <Button size="small" onClick={() => insertRegion('aside')}>&lt;aside&gt; Sidebar</Button>
            <Button size="small" onClick={() => insertRegion('footer')}>&lt;footer&gt; Footer</Button>
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold opacity-80 mb-2">
            Full Page Layout Templates
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {LAYOUT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onInsertHtml(preset.html);
                  onClose();
                }}
                className="text-left p-3 rounded-lg border border-black/15 dark:border-white/15 hover:border-blue-500 transition-colors cursor-pointer"
              >
                <div className="text-sm font-semibold">
                  {preset.icon} {preset.title}
                </div>
                <div className="text-xs opacity-75 mt-1">{preset.subtitle}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};

interface InsertMarqueeModalProps {
  open: boolean;
  onClose: () => void;
  onInsertHtml: (html: string) => void;
}

export const InsertMarqueeModal: React.FC<InsertMarqueeModalProps> = ({
  open,
  onClose,
  onInsertHtml,
}) => {
  const [text, setText] = useState('Breaking update: review checklists and daily highlights!');
  const [direction, setDirection] = useState<'left' | 'right' | 'up' | 'down'>('left');
  const [behavior, setBehavior] = useState<'scroll' | 'alternate' | 'slide'>('scroll');
  const [scrollAmount, setScrollAmount] = useState(5);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="📜 Insert Marquee Ticker"
      okText="Insert <marquee>"
      okButtonProps={{ disabled: !text.trim() }}
      onOk={() => {
        onInsertHtml(
          `<marquee direction="${direction}" behavior="${behavior}" scrollamount="${scrollAmount}">${escapeHtmlAttr(text.trim())}</marquee><p></p>`,
        );
        onClose();
      }}
    >
      <div className="space-y-3 pt-2">
        <div>
          <div className="text-xs font-medium mb-1">Marquee Text</div>
          <Input value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-xs opacity-75 mb-1">Direction</div>
            <Select
              size="small"
              className="w-full"
              value={direction}
              onChange={setDirection}
              options={[
                { value: 'left', label: 'Left' },
                { value: 'right', label: 'Right' },
                { value: 'up', label: 'Up' },
                { value: 'down', label: 'Down' },
              ]}
            />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Behavior</div>
            <Select
              size="small"
              className="w-full"
              value={behavior}
              onChange={setBehavior}
              options={[
                { value: 'scroll', label: 'Scroll' },
                { value: 'alternate', label: 'Alternate' },
                { value: 'slide', label: 'Slide' },
              ]}
            />
          </div>
          <div>
            <div className="text-xs opacity-75 mb-1">Speed</div>
            <InputNumber
              size="small"
              min={1}
              max={20}
              value={scrollAmount}
              onChange={(v) => setScrollAmount(v ?? 5)}
              className="w-full"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
};
