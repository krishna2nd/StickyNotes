import DOMPurify from 'dompurify';

export interface HtmlAnimationPreset {
  id: string;
  label: string;
  className: string;
  description: string;
}

export const HTML_ANIMATIONS: HtmlAnimationPreset[] = [
  { id: 'none', label: 'None', className: '', description: 'Static text or block' },
  { id: 'fade', label: 'Fade In', className: 'sd-anim-fade', description: 'Smooth entrance fade' },
  { id: 'slide', label: 'Slide Up', className: 'sd-anim-slide', description: 'Gentle upward glide' },
  { id: 'pulse', label: 'Pulse', className: 'sd-anim-pulse', description: 'Soft rhythmic pulse' },
  { id: 'bounce', label: 'Bounce', className: 'sd-anim-bounce', description: 'Playful bounce loop' },
  { id: 'float', label: 'Float', className: 'sd-anim-float', description: 'Slow hovering motion' },
  { id: 'glow', label: 'Neon Glow', className: 'sd-anim-glow', description: 'Glowing highlight pulse' },
  { id: 'shimmer', label: 'Gradient Shimmer', className: 'sd-anim-shimmer', description: 'Animated color sweep' },
];

export interface GradientPreset {
  id: string;
  label: string;
  css: string;
}

export const HTML_GRADIENT_PRESETS: GradientPreset[] = [
  { id: 'sunset', label: 'Sunset Coral', css: 'linear-gradient(135deg, #ff512f 0%, #dd2476 100%)' },
  { id: 'ocean', label: 'Ocean Blue', css: 'linear-gradient(135deg, #2193b0 0%, #6dd5ed 100%)' },
  { id: 'royal', label: 'Royal Violet', css: 'linear-gradient(135deg, #7f00ff 0%, #e100ff 100%)' },
  { id: 'emerald', label: 'Emerald Mint', css: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' },
  { id: 'amber', label: 'Golden Amber', css: 'linear-gradient(135deg, #f7971e 0%, #ffd200 100%)' },
  { id: 'slate', label: 'Midnight Slate', css: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)' },
];

export const LIST_ICON_PRESETS: Array<{ icon: string; label: string }> = [
  { icon: '', label: 'Default Bullet' },
  { icon: '✅', label: 'Checkmark (✅)' },
  { icon: '📌', label: 'Pin (📌)' },
  { icon: '⭐', label: 'Star (⭐)' },
  { icon: '👉', label: 'Pointer (👉)' },
  { icon: '🔥', label: 'Flame (🔥)' },
  { icon: '💎', label: 'Diamond (💎)' },
  { icon: '⚡', label: 'Bolt (⚡)' },
  { icon: '🔖', label: 'Bookmark (🔖)' },
];

export interface LayoutPreset {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  html: string;
}

export const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    id: 'classic-app',
    title: 'Classic Page (Header + Nav + Content + Aside + Footer)',
    subtitle: 'Full semantic page structure with top header, navigation bar, content, sidebar & footer',
    icon: '🧱',
    html: `<div class="sd-layout-shell" style="display: grid; gap: 12px; margin: 8px 0;">
  <header style="padding: 12px 16px; border-radius: 8px; background: linear-gradient(135deg, #1677ff 0%, #722ed1 100%); color: #ffffff;">
    <h2 style="margin: 0;">Page Header Title</h2>
    <p style="margin: 4px 0 0; opacity: 0.9;">Subtitle or summary banner</p>
  </header>
  <nav style="display: flex; flex-wrap: wrap; gap: 12px; padding: 8px 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25);">
    <strong>Navigation:</strong>
    <a href="#overview">Overview</a>
    <a href="#notes">Notes</a>
    <a href="#resources">Resources</a>
  </nav>
  <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 12px; align-items: start;">
    <main style="padding: 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25);">
      <h3 style="margin-top: 0;">Main Content</h3>
      <p>Write your primary article, diary entry, or structured documentation here.</p>
    </main>
    <aside style="padding: 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25); background: rgba(127,127,127,0.06);">
      <h4 style="margin-top: 0;">Aside / Sidebar</h4>
      <p>Key takeaways, links, or quick metadata.</p>
    </aside>
  </div>
  <footer style="padding: 8px 12px; border-radius: 6px; border-top: 1px solid rgba(127,127,127,0.25); font-size: 0.9em; opacity: 0.85;">
    Footer — Notes &amp; References
  </footer>
</div><p></p>`,
  },
  {
    id: 'holy-grail',
    title: '3-Column Holy Grail (Nav + Content + Aside)',
    subtitle: 'Left navigation rail, center content canvas, right sidebar, header & footer',
    icon: '🏛️',
    html: `<div class="sd-layout-shell" style="display: grid; gap: 12px; margin: 8px 0;">
  <header style="padding: 12px 16px; border-radius: 8px; border: 1px solid rgba(127,127,127,0.25);">
    <h2 style="margin: 0;">Dashboard Header</h2>
  </header>
  <div style="display: grid; grid-template-columns: 1fr 2fr 1fr; gap: 12px; align-items: start;">
    <nav style="padding: 10px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25);">
      <strong>Nav Menu</strong>
      <ul data-list-icon="👉">
        <li>Section One</li>
        <li>Section Two</li>
        <li>Section Three</li>
      </ul>
    </nav>
    <main style="padding: 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25);">
      <h3 style="margin-top: 0;">Center Content</h3>
      <p>Primary body content sits in the center column.</p>
    </main>
    <aside style="padding: 10px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25);">
      <strong>Aside Notes</strong>
      <p>Callout or secondary panel.</p>
    </aside>
  </div>
  <footer style="padding: 8px 12px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.25); text-align: center;">
    Footer Summary
  </footer>
</div><p></p>`,
  },
  {
    id: 'multi-column',
    title: 'Multi-Column Magazine Editorial',
    subtitle: 'CSS multi-column text flow with animated gradient heading',
    icon: '📰',
    html: `<article style="margin: 8px 0;">
  <header style="margin-bottom: 10px;">
    <h2 class="sd-anim-fade" style="margin: 0; background: linear-gradient(135deg, #f7971e 0%, #ffd200 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">Editorial Feature Headline</h2>
  </header>
  <section style="column-count: 2; column-gap: 20px;">
    <p>Paragraph one flows naturally across two responsive columns so long notes read like a crisp magazine layout.</p>
    <p>Paragraph two continues smoothly into the second column with balanced margins and clean typography.</p>
  </section>
</article><p></p>`,
  },
  {
    id: 'hero-cards',
    title: 'Gradient Hero + Feature Columns',
    subtitle: 'Animated gradient header with 3 feature boxes & footer',
    icon: '✨',
    html: `<section style="display: grid; gap: 12px; margin: 8px 0;">
  <header class="sd-anim-fade" style="padding: 18px; border-radius: 10px; background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%); color: #052e16; text-align: center;">
    <h2 style="margin: 0;">Hero Highlight Banner</h2>
    <p style="margin: 6px 0 0;">Key objective, launch summary, or weekly focus</p>
  </header>
  <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
    <div style="padding: 10px; border-radius: 8px; border: 1px solid rgba(127,127,127,0.25);">
      <strong>Column 1</strong>
      <p>First highlight card</p>
    </div>
    <div style="padding: 10px; border-radius: 8px; border: 1px solid rgba(127,127,127,0.25);">
      <strong>Column 2</strong>
      <p>Second highlight card</p>
    </div>
    <div style="padding: 10px; border-radius: 8px; border: 1px solid rgba(127,127,127,0.25);">
      <strong>Column 3</strong>
      <p>Third highlight card</p>
    </div>
  </div>
  <footer style="text-align: right; opacity: 0.75; font-size: 0.85em;">Updated today</footer>
</section><p></p>`,
  },
];

const ALLOWED_HTML_TAGS = [
  'a', 'abbr', 'address', 'article', 'aside', 'audio', 'b', 'bdi', 'bdo',
  'blockquote', 'br', 'caption', 'cite', 'code', 'col', 'colgroup', 'dd',
  'del', 'details', 'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure',
  'font', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'i', 'img',
  'ins', 'kbd', 'li', 'main', 'mark', 'marquee', 'nav', 'ol', 'p', 'pre',
  'q', 's', 'samp', 'section', 'small', 'source', 'span', 'strong', 'sub',
  'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time',
  'tr', 'u', 'ul', 'var', 'video',
];

const ALLOWED_HTML_ATTR = [
  'alt', 'align', 'autoplay', 'behavior', 'bgcolor', 'border', 'cellpadding',
  'cellspacing', 'class', 'color', 'colspan', 'controls', 'data-anim', 'data-list-icon',
  'data-z', 'direction', 'face', 'height', 'href', 'id', 'loop', 'muted', 'name',
  'poster', 'preload', 'referrerpolicy', 'rel', 'rowspan', 'scrollamount',
  'scrolldelay', 'size', 'src', 'start', 'style', 'target', 'title', 'type', 'valign',
  'width',
];

export const HTML_SANITIZER_CONFIG = {
  ALLOWED_TAGS: ALLOWED_HTML_TAGS,
  ALLOWED_ATTR: ALLOWED_HTML_ATTR,
  ALLOWED_URI_REGEXP:
    /^(?:(?:https?|mailto|tel|attachment|blob|data):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i,
};

const ALLOWED_TAG_SET = new Set(ALLOWED_HTML_TAGS);

export function sanitizeRichHtml(
  rawHtml: string,
  resolvedAttachments?: Record<string, string>,
): string {
  let raw = rawHtml || '';
  if (resolvedAttachments) {
    raw = raw.replace(/attachment:\/\/([a-zA-Z0-9_-]+)/g, (_f, id: string) => {
      return resolvedAttachments[id] ?? '';
    });
  }
  if (typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(raw, HTML_SANITIZER_CONFIG);
  }
  // Pure Node unit-test fallback (browser/extension always uses DOMPurify.sanitize)
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (match, tag: string) =>
      ALLOWED_TAG_SET.has(tag.toLowerCase()) ? match : '',
    );
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
