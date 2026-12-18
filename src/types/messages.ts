import type { NoteType } from './models';

export interface PageClipPayload {
  type: NoteType;
  title: string;
  url: string;
  favicon: string;
  selectedText: string;
  excerpt: string;
  articleHtml: string;
  articleText: string;
  readingTimeMin: number;
  imageUrl?: string;
  capturedAt: number;
}

export type ExtensionRequestMessage =
  | { kind: 'EXTRACT_PAGE_CONTENT' }
  | { kind: 'SAVE_CLIP_OR_LINK'; payload: PageClipPayload; groupId?: string | null; importanceId?: string; tags?: string[] }
  | { kind: 'SCHEDULE_REMINDER'; noteId: string; title: string; reminderAt: number | null }
  | { kind: 'OPEN_DASHBOARD'; tab?: string; noteId?: string }
  | { kind: 'SYNC_STARTUP_SETTINGS' };

export type ExtensionResponseMessage =
  | { ok: true; data?: PageClipPayload; noteId?: string; duplicateNoteId?: string }
  | { ok: false; error: string };
