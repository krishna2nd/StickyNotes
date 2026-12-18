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
