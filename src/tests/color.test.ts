import { describe, expect, it } from 'vitest';
import {
  HTML_BG_COLOR_PRESETS,
  HTML_FONT_COLOR_PRESETS,
  PRIORITY_COLOR_PRESETS,
  TAG_COLOR_PRESETS,
  getTagBadgeStyle,
} from '../utils/color';

describe('color palettes & tag badge styling', () => {
  it('provides rich preset palettes for HTML editor, priorities, and tags', () => {
    expect(HTML_FONT_COLOR_PRESETS.length).toBeGreaterThanOrEqual(30);
    expect(HTML_BG_COLOR_PRESETS.length).toBeGreaterThanOrEqual(24);
    expect(PRIORITY_COLOR_PRESETS.length).toBeGreaterThanOrEqual(20);
    expect(TAG_COLOR_PRESETS.length).toBeGreaterThanOrEqual(16);
  });

  it('returns null for uncolored tags and valid themed badge styles for custom tags', () => {
    expect(getTagBadgeStyle('plain', undefined, false)).toBeNull();
    expect(getTagBadgeStyle('plain', { work: '#1677ff' }, true)).toBeNull();

    const light = getTagBadgeStyle('work', { work: '#1677ff' }, false);
    expect(light).not.toBeNull();
    expect(light?.backgroundColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(light?.borderColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(light?.color).toMatch(/^#[0-9a-f]{6}$/i);

    const dark = getTagBadgeStyle('work', { work: '#1677ff' }, true);
    expect(dark).not.toBeNull();
    expect(dark?.backgroundColor).not.toBe(light?.backgroundColor);
  });
});
