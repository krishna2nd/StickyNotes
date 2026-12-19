import { describe, expect, it } from 'vitest';
import { LAYOUT_PRESETS, sanitizeRichHtml } from '../utils/htmlSanitizer';

describe('sanitizeRichHtml', () => {
  it('preserves semantic layout regions, dl/dt/dd, table, marquee, video, and audio', () => {
    const input = `
      <header style="background: linear-gradient(135deg, #1677ff, #722ed1); z-index: 5;">Top</header>
      <nav><a href="https://example.com" target="_blank">Nav</a></nav>
      <main style="column-count: 2;">
        <dl><dt>Term</dt><dd>Definition</dd></dl>
        <ul data-list-icon="✅"><li>Task</li></ul>
        <marquee direction="left" scrollamount="4">Ticker notice</marquee>
        <table><thead><tr><th>Col</th></tr></thead><tbody><tr><td style="vertical-align: middle;">Val</td></tr></tbody></table>
        <video controls src="https://example.com/demo.mp4"></video>
        <audio controls src="https://example.com/audio.mp3"></audio>
      </main>
      <aside>Side</aside>
      <footer>Foot</footer>
    `;
    const clean = sanitizeRichHtml(input);
    expect(clean).toContain('<header');
    expect(clean).toContain('<nav>');
    expect(clean).toContain('<main');
    expect(clean).toContain('<aside>');
    expect(clean).toContain('<footer>');
    expect(clean).toContain('<dl>');
    expect(clean).toContain('<dt>');
    expect(clean).toContain('<dd>');
    expect(clean).toContain('data-list-icon="✅"');
    expect(clean).toContain('<marquee');
    expect(clean).toContain('<video');
    expect(clean).toContain('<audio');
    expect(clean).toContain('z-index: 5');
    expect(clean).toContain('column-count: 2');
  });

  it('strips dangerous scripts and event handlers while resolving attachment:// links', () => {
    const input = `<p onclick="alert(1)">Hello</p><script>evil()</script><img src="attachment://att-1" onerror="steal()" />`;
    const clean = sanitizeRichHtml(input, { 'att-1': 'blob:https://local/123' });
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('onerror');
    expect(clean).toContain('src="blob:https://local/123"');
  });

  it('ships valid layout presets containing semantic tags', () => {
    expect(LAYOUT_PRESETS.length).toBeGreaterThanOrEqual(4);
    const classic = LAYOUT_PRESETS.find((p) => p.id === 'classic-app');
    expect(classic?.html).toContain('<header');
    expect(classic?.html).toContain('<nav');
    expect(classic?.html).toContain('<main');
    expect(classic?.html).toContain('<aside');
    expect(classic?.html).toContain('<footer');
  });

  it('preserves inline span colors, background highlights, and legacy font color tags', () => {
    const input = `<p><span style="color: #dc2626; background-color: #fef08a;">Colored</span> and <font color="#1677ff" size="4">Legacy</font></p>`;
    const clean = sanitizeRichHtml(input);
    expect(clean).toContain('color: #dc2626');
    expect(clean).toContain('background-color: #fef08a');
    expect(clean).toContain('<font color="#1677ff"');
  });
});
