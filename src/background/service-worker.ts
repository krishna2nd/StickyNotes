import { db } from '../db/database';
import { NotesRepo } from '../db/repositories';
import { ensureSeeded } from '../db/seed';
import type { ExtensionRequestMessage, ExtensionResponseMessage, PageClipPayload } from '../types/messages';
import { findDuplicateUrlNote } from '../utils/reading';

interface StoredStartupSettings {
  openOnStartup: boolean;
  useAsNewTab: boolean;
  openAsPinnedTab: boolean;
  defaultTab: string;
}

const DEFAULT_STARTUP: StoredStartupSettings = {
  openOnStartup: true,
  useAsNewTab: true,
  openAsPinnedTab: false,
  defaultTab: 'last-used',
};

async function getStartupSettings(): Promise<StoredStartupSettings> {
  try {
    const res = await chrome.storage.local.get('stickyDiaryStartupSettings');
    const saved = res?.stickyDiaryStartupSettings as Partial<StoredStartupSettings> | undefined;
    if (saved) {
      return { ...DEFAULT_STARTUP, ...saved };
    }
  } catch {
    // Fallback to IndexedDB settings
  }
  const dbSettings = await db.settings.get('app');
  if (dbSettings) {
    return {
      openOnStartup: dbSettings.openOnStartup,
      useAsNewTab: dbSettings.useAsNewTab,
      openAsPinnedTab: dbSettings.openAsPinnedTab,
      defaultTab: dbSettings.defaultTab,
    };
  }
  return DEFAULT_STARTUP;
}

async function openOrFocusDashboard(options?: {
  pinned?: boolean;
  welcome?: boolean;
  tab?: string;
  noteId?: string;
}): Promise<void> {
  const base = chrome.runtime.getURL('dashboard.html');
  const params = new URLSearchParams();
  if (options?.welcome) params.set('welcome', '1');
  if (options?.tab) params.set('tab', options.tab);
  if (options?.noteId) params.set('noteId', options.noteId);
  const targetUrl = params.toString() ? `${base}?${params.toString()}` : base;

  const existingTabs = await chrome.tabs.query({ url: `${base}*` });
  if (existingTabs.length > 0 && existingTabs[0].id !== undefined) {
    await chrome.tabs.update(existingTabs[0].id, {
      active: true,
      ...(options?.noteId || options?.tab ? { url: targetUrl } : {}),
    });
    if (existingTabs[0].windowId !== undefined) {
      await chrome.windows.update(existingTabs[0].windowId, { focused: true });
    }
    return;
  }

  await chrome.tabs.create({
    url: targetUrl,
    pinned: Boolean(options?.pinned),
  });
}

function createContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'stickydiary-clip-selection',
      title: '✂️ Save selection to StickyDiary',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: 'stickydiary-clip-page',
      title: '✂️ Save page to StickyDiary',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'stickydiary-save-link',
      title: '📖 Save link to Read Later',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: 'stickydiary-read-later-page',
      title: '📖 Save page for Read Later',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'stickydiary-save-image',
      title: '🖼️ Save image to StickyDiary',
      contexts: ['image'],
    });
  });
}

function showNotification(id: string, title: string, message: string): void {
  chrome.notifications.create(id, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
    title,
    message,
  });
}

async function extractFromTab(tabId: number): Promise<PageClipPayload | null> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/clipper.js'],
    });
    const resp = (await chrome.tabs.sendMessage(tabId, {
      kind: 'EXTRACT_PAGE_CONTENT',
    } satisfies ExtensionRequestMessage)) as ExtensionResponseMessage | undefined;
    if (resp?.ok && resp.data) {
      return resp.data;
    }
  } catch {
    // Restricted URL or script blocked
  }
  return null;
}

chrome.runtime.onInstalled.addListener(async (details) => {
  await ensureSeeded();
  createContextMenus();

  const current = await getStartupSettings();
  await chrome.storage.local.set({ stickyDiaryStartupSettings: current });

  if (details.reason === 'install') {
    await openOrFocusDashboard({
      pinned: current.openAsPinnedTab,
      welcome: true,
    });
  }
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureSeeded();
  const settings = await getStartupSettings();
  if (settings.openOnStartup) {
    await openOrFocusDashboard({ pinned: settings.openAsPinnedTab });
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  await ensureSeeded();

  if (info.menuItemId === 'stickydiary-save-image' && info.srcUrl) {
    const note = await NotesRepo.create({
      type: 'clip',
      contentType: 'image',
      title: tab?.title ? `Image from ${tab.title}` : 'Saved Web Image',
      body: `![Saved image](${info.srcUrl})\n\nSource: ${info.pageUrl ?? info.srcUrl}`,
      url: info.pageUrl ?? info.srcUrl,
      favicon: tab?.favIconUrl ?? '',
      mediaUrls: [info.srcUrl],
      importanceId: 'info',
      tags: ['image', 'web-clip'],
    });
    showNotification(`note:${note.id}`, 'StickyDiary — Image Saved', note.title);
    return;
  }

  if (info.menuItemId === 'stickydiary-save-link' && info.linkUrl) {
    const allNotes = await NotesRepo.getAll();
    const duplicate = findDuplicateUrlNote(allNotes, info.linkUrl);
    if (duplicate) {
      showNotification(`note:${duplicate.id}`, 'StickyDiary — Already Saved', `${duplicate.title || info.linkUrl} is already in StickyDiary.`);
      return;
    }
    const note = await NotesRepo.create({
      type: 'link',
      contentType: 'markdown',
      title: info.selectionText || info.linkUrl,
      body: `Saved link from ${tab?.title || info.pageUrl || 'browser'}.`,
      url: info.linkUrl,
      favicon: tab?.favIconUrl ?? '',
      excerpt: info.selectionText || '',
      readingTimeMin: 2,
      importanceId: 'none',
      tags: ['read-later'],
    });
    showNotification(`note:${note.id}`, 'StickyDiary — Saved for Later', note.title);
    return;
  }

  if (info.menuItemId === 'stickydiary-clip-selection' && info.selectionText) {
    const pageUrl = info.pageUrl || tab?.url || '';
    const note = await NotesRepo.create({
      type: 'clip',
      contentType: 'markdown',
      title: tab?.title ? `Clip: ${tab.title}` : 'Web Selection Clip',
      body: `> ${info.selectionText.replace(/\n/g, '\n> ')}\n\nClipped on ${new Date().toLocaleString()}`,
      url: pageUrl,
      favicon: tab?.favIconUrl ?? '',
      excerpt: info.selectionText.slice(0, 220),
      importanceId: 'info',
      tags: ['clip'],
    });
    showNotification(`note:${note.id}`, 'StickyDiary — Selection Clipped', note.title);
    return;
  }

  if (tab?.id && (info.menuItemId === 'stickydiary-clip-page' || info.menuItemId === 'stickydiary-read-later-page')) {
    const isReadLater = info.menuItemId === 'stickydiary-read-later-page';
    const extracted = await extractFromTab(tab.id);
    const targetUrl = extracted?.url || info.pageUrl || tab.url || '';

    if (isReadLater && targetUrl) {
      const allNotes = await NotesRepo.getAll();
      const duplicate = findDuplicateUrlNote(allNotes, targetUrl);
      if (duplicate) {
        showNotification(`note:${duplicate.id}`, 'StickyDiary — Already Saved', `${duplicate.title || targetUrl} is already in Read Later.`);
        return;
      }
    }

    const note = await NotesRepo.create({
      type: isReadLater ? 'link' : 'clip',
      contentType: 'markdown',
      title: extracted?.title || tab.title || targetUrl || 'Clipped Page',
      body: extracted?.articleText || extracted?.excerpt || '',
      url: targetUrl,
      favicon: extracted?.favicon || tab.favIconUrl || '',
      excerpt: extracted?.excerpt || '',
      readingTimeMin: extracted?.readingTimeMin ?? 1,
      articleHtml: extracted?.articleHtml || '',
      importanceId: isReadLater ? 'none' : 'info',
      tags: [isReadLater ? 'read-later' : 'clip'],
    });
    showNotification(
      `note:${note.id}`,
      isReadLater ? 'StickyDiary — Saved for Later' : 'StickyDiary — Page Clipped',
      note.title,
    );
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith('reminder:')) return;
  const noteId = alarm.name.slice('reminder:'.length);
  const note = await NotesRepo.getById(noteId);
  if (!note || note.archived || note.deletedAt != null) return;
  showNotification(`note:${note.id}`, `⏰ StickyDiary Reminder`, note.title || 'Untitled Note');
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  chrome.notifications.clear(notificationId);
  if (notificationId.startsWith('note:')) {
    const noteId = notificationId.slice('note:'.length);
    await openOrFocusDashboard({ noteId });
  } else {
    await openOrFocusDashboard();
  }
});

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionRequestMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (res: ExtensionResponseMessage) => void,
  ) => {
    if (message.kind === 'SCHEDULE_REMINDER') {
      const alarmName = `reminder:${message.noteId}`;
      chrome.alarms.clear(alarmName, () => {
        if (message.reminderAt && message.reminderAt > Date.now()) {
          chrome.alarms.create(alarmName, { when: message.reminderAt });
        }
        sendResponse({ ok: true });
      });
      return true;
    }

    if (message.kind === 'OPEN_DASHBOARD') {
      openOrFocusDashboard({ tab: message.tab, noteId: message.noteId })
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.kind === 'SYNC_STARTUP_SETTINGS') {
      getStartupSettings()
        .then((s) => chrome.storage.local.set({ stickyDiaryStartupSettings: s }))
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    return false;
  },
);
