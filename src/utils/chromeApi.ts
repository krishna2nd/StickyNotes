import type { ExtensionRequestMessage, ExtensionResponseMessage, PageClipPayload } from '../types/messages';
import type { AppSettings } from '../types/models';

export function isExtensionContext(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime) &&
    Boolean(chrome.runtime.id)
  );
}

export function getDashboardUrl(): string {
  if (isExtensionContext() && chrome.runtime.getURL) {
    return chrome.runtime.getURL('dashboard.html');
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/dashboard.html`;
  }
  return 'dashboard.html';
}

export async function syncStartupSettingsToExtensionStorage(settings: AppSettings): Promise<void> {
  if (!isExtensionContext() || !chrome.storage?.local) return;
  try {
    await chrome.storage.local.set({
      stickyDiaryStartupSettings: {
        openOnStartup: settings.openOnStartup,
        useAsNewTab: settings.useAsNewTab,
        openAsPinnedTab: settings.openAsPinnedTab,
        defaultTab: settings.defaultTab,
      },
    });
  } catch {
    // Ignore outside extension context
  }
}

export async function scheduleNoteReminder(
  noteId: string,
  title: string,
  reminderAt: number | null,
): Promise<void> {
  if (!isExtensionContext() || !chrome.runtime?.sendMessage) return;
  const msg: ExtensionRequestMessage = {
    kind: 'SCHEDULE_REMINDER',
    noteId,
    title,
    reminderAt,
  };
  try {
    await chrome.runtime.sendMessage(msg);
  } catch {
    // Service worker may be asleep or absent in web preview
  }
}

export async function openDashboardInExtension(tab?: string, noteId?: string): Promise<void> {
  if (isExtensionContext() && chrome.tabs?.create && chrome.runtime?.getURL) {
    const base = chrome.runtime.getURL('dashboard.html');
    const params = new URLSearchParams();
    if (tab) params.set('tab', tab);
    if (noteId) params.set('noteId', noteId);
    const url = params.toString() ? `${base}?${params.toString()}` : base;

    const existing = await chrome.tabs.query({ url: `${base}*` });
    if (existing.length > 0 && existing[0].id !== undefined) {
      await chrome.tabs.update(existing[0].id, { active: true, url });
      if (existing[0].windowId !== undefined) {
        await chrome.windows.update(existing[0].windowId, { focused: true });
      }
      return;
    }
    await chrome.tabs.create({ url });
    return;
  }

  if (typeof window !== 'undefined') {
    window.location.href = '/index.html';
  }
}

export async function extractActiveTabContent(): Promise<PageClipPayload | null> {
  if (!isExtensionContext() || !chrome.tabs?.query || !chrome.scripting?.executeScript) {
    return null;
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id || !activeTab.url) return null;

  // Cannot inject into chrome:// or brave:// internal pages
  if (/^(chrome|brave|edge|about):\/\//i.test(activeTab.url)) {
    return {
      type: 'link',
      title: activeTab.title ?? activeTab.url,
      url: activeTab.url,
      favicon: activeTab.favIconUrl ?? '',
      selectedText: '',
      excerpt: '',
      articleHtml: '',
      articleText: '',
      readingTimeMin: 1,
      capturedAt: Date.now(),
    };
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      files: ['content/clipper.js'],
    });

    const response = (await chrome.tabs.sendMessage(activeTab.id, {
      kind: 'EXTRACT_PAGE_CONTENT',
    } satisfies ExtensionRequestMessage)) as ExtensionResponseMessage | undefined;

    if (response?.ok && response.data) {
      return {
        ...response.data,
        favicon: response.data.favicon || activeTab.favIconUrl || '',
      };
    }
  } catch {
    // Fallback to active tab metadata if scripting is blocked on special pages
  }

  return {
    type: 'link',
    title: activeTab.title ?? activeTab.url,
    url: activeTab.url,
    favicon: activeTab.favIconUrl ?? '',
    selectedText: '',
    excerpt: '',
    articleHtml: '',
    articleText: '',
    readingTimeMin: 1,
    capturedAt: Date.now(),
  };
}
