export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function parseHex(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { r: 140, g: 140, b: 140 };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function blendHex(foregroundHex: string, backgroundHex: string, fgWeight: number): string {
  const fg = parseHex(foregroundHex);
  const bg = parseHex(backgroundHex);
  const w = Math.max(0, Math.min(1, fgWeight));
  return rgbToHex({
    r: fg.r * w + bg.r * (1 - w),
    g: fg.g * w + bg.g * (1 - w),
    b: fg.b * w + bg.b * (1 - w),
  });
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const channel = (val: number) => {
    const c = val / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function getContrastTextColor(bgHex: string): '#14171a' | '#f3f5f8' {
  const lum = getRelativeLuminance(bgHex);
  return lum > 0.36 ? '#14171a' : '#f3f5f8';
}

export interface NoteCardPalette {
  background: string;
  border: string;
  foldCorner: string;
  text: string;
  mutedText: string;
  hoverSurface: string;
  scrollbarThumb: string;
}

export function getNoteCardPalette(
  importanceColor: string,
  isDark: boolean,
  tintStrength = 0.85,
  darkBase = '#111318',
): NoteCardPalette {
  if (isDark) {
    const strength = Math.max(0.1, Math.min(0.32, tintStrength > 0.5 ? 0.18 : tintStrength));
    const background = blendHex(importanceColor, darkBase, strength);
    const border = blendHex(importanceColor, '#262934', 0.42);
    const foldCorner = blendHex(importanceColor, '#090a0d', 0.35);
    const hoverSurface = blendHex(importanceColor, darkBase, strength + 0.06);
    const scrollbarThumb = blendHex(importanceColor, '#4b5563', 0.45);
    return {
      background,
      border,
      foldCorner,
      text: '#eceff4',
      mutedText: '#a5adbc',
      hoverSurface,
      scrollbarThumb,
    };
  }

  const lightPaper = '#fcfcfa';
  const weight = Math.max(0.22, Math.min(0.65, tintStrength * 0.45));
  const background = blendHex(importanceColor, lightPaper, weight);
  const border = blendHex(importanceColor, '#d4d4cf', 0.45);
  const foldCorner = blendHex(importanceColor, '#d6d3cb', 0.55);
  const hoverSurface = blendHex(importanceColor, lightPaper, Math.min(0.75, weight + 0.08));
  const text = getContrastTextColor(background);
  const mutedText = text === '#14171a' ? '#4a5058' : '#cbd5e1';
  const scrollbarThumb = blendHex(importanceColor, '#9ca3af', 0.45);
  return {
    background,
    border,
    foldCorner,
    text,
    mutedText,
    hoverSurface,
    scrollbarThumb,
  };
}

export const HTML_FONT_COLOR_PRESETS: string[] = [
  // Neutrals & inks
  '#000000', '#1f2937', '#374151', '#4b5563', '#6b7280', '#9ca3af', '#d1d5db', '#ffffff',
  // Warm tones
  '#7f1d1d', '#dc2626', '#ef4444', '#f87171', '#ea580c', '#f97316', '#fb923c', '#f59e0b',
  '#b45309', '#eab308', '#facc15', '#84cc16', '#15803d', '#22c55e', '#10b981', '#14b8a6',
  // Cool tones & accents
  '#0e7490', '#06b6d4', '#0284c7', '#1677ff', '#2563eb', '#4f46e5', '#7c3aed', '#9333ea',
  '#a855f7', '#c026d3', '#db2777', '#e11d48',
];

export const HTML_BG_COLOR_PRESETS: string[] = [
  // Soft highlights
  '#fef9c3', '#fef08a', '#fde047', '#ffedd5', '#fed7aa', '#fee2e2', '#fecaca', '#fce7f3',
  '#fae8ff', '#f3e8ff', '#e0e7ff', '#dbeafe', '#e0f2fe', '#cffafe', '#ccfbf1', '#dcfce7',
  '#ecfccb', '#f3f4f6',
  // Rich / bold fills
  '#ef4444', '#f97316', '#f59e0b', '#22c55e', '#06b6d4', '#1677ff', '#6366f1', '#9333ea',
  '#ec4899', '#334155', '#1e293b', '#0f172a',
];

export const PRIORITY_COLOR_PRESETS: string[] = [
  '#ff4d4f', '#cf1322', '#fa541c', '#fa8c16', '#d46b08', '#faad14', '#fadb14', '#a0d911',
  '#52c41a', '#389e0d', '#13c2c2', '#08979c', '#1677ff', '#0958d9', '#2f54eb', '#1d39c4',
  '#722ed1', '#531dab', '#eb2f96', '#c41d7f', '#595959', '#8c8c8c', '#d9d9d9', '#000000',
];

export const TAG_COLOR_PRESETS: string[] = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#14b8a6',
  '#06b6d4', '#0ea5e9', '#1677ff', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef',
  '#ec4899', '#f43f5e', '#64748b', '#475569',
];

export interface TagBadgeStyle {
  backgroundColor: string;
  borderColor: string;
  color: string;
}

export function getTagBadgeStyle(
  tag: string,
  tagColors: Record<string, string> | undefined,
  isDark: boolean,
): TagBadgeStyle | null {
  const hex = tagColors?.[tag];
  if (!hex) return null;
  const backgroundColor = blendHex(hex, isDark ? '#14161d' : '#ffffff', isDark ? 0.34 : 0.22);
  const borderColor = blendHex(hex, isDark ? '#2a2e3b' : '#e5e7eb', isDark ? 0.65 : 0.55);
  const color = isDark ? blendHex(hex, '#ffffff', 0.45) : blendHex(hex, '#111827', 0.65);
  return { backgroundColor, borderColor, color };
}

