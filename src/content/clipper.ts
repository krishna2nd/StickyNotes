import { Readability } from '@mozilla/readability';
import type { ExtensionRequestMessage, ExtensionResponseMessage, PageClipPayload } from '../types/messages';

function getFaviconUrl(): string {
  const selectors = [
    'link[rel="icon"]',
    'link[rel="shortcut icon"]',
    'link[rel="apple-touch-icon"]',
  ];
  for (const selector of selectors) {
    const el = document.querySelector<HTMLLinkElement>(selector);
    if (el?.href) {
      return el.href;
    }
  }
  return `${window.location.origin}/favicon.ico`;
}

function estimateReadingTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function extractCurrentPage(): PageClipPayload {
  const selectedText = window.getSelection()?.toString().trim() ?? '';
  let articleTitle = document.title || window.location.href;
  let excerpt = '';
  let articleHtml = '';
  let articleText = '';

  try {
    const clonedDoc = document.cloneNode(true) as Document;
    const reader = new Readability(clonedDoc);
    const parsed = reader.parse();
    if (parsed) {
      articleTitle = parsed.title || articleTitle;
      excerpt = parsed.excerpt || '';
      articleHtml = parsed.content || '';
      articleText = parsed.textContent?.trim() || '';
    }
  } catch {
    // Fallback to raw document body text if Readability throws on unusual DOM
  }

  if (!articleText) {
    articleText = (document.body?.innerText || '').trim().slice(0, 12000);
  }
  if (!excerpt) {
    const metaDesc = document
      .querySelector<HTMLMetaElement>('meta[name="description"], meta[property="og:description"]')
      ?.content?.trim();
    excerpt = metaDesc || articleText.slice(0, 240);
  }

  return {
    type: 'clip',
    title: articleTitle,
    url: window.location.href,
    favicon: getFaviconUrl(),
    selectedText,
    excerpt,
    articleHtml,
    articleText: selectedText || articleText.slice(0, 8000),
    readingTimeMin: estimateReadingTime(articleText),
    capturedAt: Date.now(),
  };
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener(
    (
      message: ExtensionRequestMessage,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (res: ExtensionResponseMessage) => void,
    ) => {
      if (message?.kind === 'EXTRACT_PAGE_CONTENT') {
        try {
          const data = extractCurrentPage();
          sendResponse({ ok: true, data });
        } catch (err) {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to extract page content.',
          });
        }
        return true;
      }
      return false;
    },
  );
}
