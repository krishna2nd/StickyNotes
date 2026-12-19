import JSZip from 'jszip';
import { z } from 'zod';
import type { StickyDiaryDatabase } from '../db/database';
import { DEFAULT_IMPORTANCE_LEVELS, DEFAULT_SETTINGS } from '../db/seed';
import type {
  Attachment,
  ExportedAttachment,
  ImportConflictStrategy,
  StickyDiaryBackup,
} from '../types/models';

const GroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: z.string().min(1),
  order: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

const ImportanceLevelSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  glyph: z.string().optional().default('⚪'),
  color: z.string().min(1),
  rank: z.number(),
});

const NoteSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['note', 'clip', 'link']),
  contentType: z.string().optional().default('markdown'),
  title: z.string(),
  body: z.string(),
  importanceId: z.string().min(1),
  groupId: z.string().nullable(),
  tags: z.array(z.string()),
  pinned: z.boolean(),
  archived: z.boolean(),
  favourite: z.boolean(),
  read: z.boolean(),
  url: z.string(),
  favicon: z.string(),
  excerpt: z.string(),
  readingTimeMin: z.number(),
  articleHtml: z.string().optional(),
  mediaUrls: z.array(z.string()).optional(),
  reminderAt: z.number().nullable(),
  deletedAt: z.number().nullable().optional().default(null),
  customWidth: z.number().nullable().optional(),
  customHeight: z.number().nullable().optional(),
  order: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

const ExportedAttachmentSchema = z.object({
  id: z.string().min(1),
  noteId: z.string().min(1),
  name: z.string(),
  mimeType: z.string(),
  size: z.number(),
  dataUrl: z.string(),
  createdAt: z.number(),
});

export const StickyDiaryBackupSchema = z.object({
  app: z.literal('StickyDiary'),
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  settings: z.record(z.string(), z.unknown()).optional().default({}),
  groups: z.array(GroupSchema),
  importanceLevels: z.array(ImportanceLevelSchema).optional().default(DEFAULT_IMPORTANCE_LEVELS),
  notes: z.array(NoteSchema),
  attachments: z.array(ExportedAttachmentSchema).optional().default([]),
});

export interface BackupPreviewSummary {
  noteCount: number;
  groupCount: number;
  tagCount: number;
  attachmentCount: number;
  exportedAt: string;
}

export type BackupParseResult =
  | { ok: true; data: StickyDiaryBackup; summary: BackupPreviewSummary }
  | { ok: false; error: string };

export async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to encode attachment.'));
      reader.readAsDataURL(blob);
    });
  }
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'image/png'): Blob {
  const parts = dataUrl.split(',');
  if (parts.length < 2) {
    return new Blob([], { type: fallbackMime });
  }
  const header = parts[0];
  const base64 = parts[1];
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch?.[1] ?? fallbackMime;
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export interface ExportScopeOptions {
  scope: 'all' | 'group' | 'selected';
  groupId?: string | null;
  noteIds?: string[];
}

export async function exportStickyDiaryBackup(
  database: StickyDiaryDatabase,
  options: ExportScopeOptions = { scope: 'all' },
): Promise<StickyDiaryBackup> {
  const allNotes = await database.notes.toArray();
  const allGroups = await database.groups.orderBy('order').toArray();
  const importanceLevels = await database.importanceLevels.orderBy('rank').toArray();
  const settings = await database.settings.get('app');

  let notes = allNotes;
  let groups = allGroups;

  if (options.scope === 'group' && options.groupId !== undefined) {
    notes = allNotes.filter((n) => n.groupId === options.groupId);
    groups = allGroups.filter((g) => g.id === options.groupId);
  } else if (options.scope === 'selected' && options.noteIds) {
    const selectedSet = new Set(options.noteIds);
    notes = allNotes.filter((n) => selectedSet.has(n.id));
    const groupIdSet = new Set(notes.map((n) => n.groupId).filter((id): id is string => Boolean(id)));
    groups = allGroups.filter((g) => groupIdSet.has(g.id));
  }

  const noteIdSet = new Set(notes.map((n) => n.id));
  const rawAttachments = (await database.attachments.toArray()).filter((a) => noteIdSet.has(a.noteId));
  const exportedAttachments: ExportedAttachment[] = [];

  for (const att of rawAttachments) {
    exportedAttachments.push({
      id: att.id,
      noteId: att.noteId,
      name: att.name,
      mimeType: att.mimeType,
      size: att.size,
      dataUrl: await blobToDataUrl(att.blob),
      createdAt: att.createdAt,
    });
  }

  return {
    app: 'StickyDiary',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: settings ?? DEFAULT_SETTINGS,
    groups,
    importanceLevels: importanceLevels.length > 0 ? importanceLevels : DEFAULT_IMPORTANCE_LEVELS,
    notes,
    attachments: exportedAttachments,
  };
}

export function parseAndValidateBackup(rawJson: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please check the file syntax.' };
  }

  const checked = StickyDiaryBackupSchema.safeParse(parsed);
  if (!checked.success) {
    const issue = checked.error.issues[0];
    const path = issue?.path?.join('.') || 'root';
    return {
      ok: false,
      error: `Backup schema mismatch at "${path}": ${issue?.message ?? 'Invalid StickyDiary format.'}`,
    };
  }

  const data = checked.data as StickyDiaryBackup;
  const tagSet = new Set<string>();
  for (const note of data.notes) {
    for (const tag of note.tags) {
      tagSet.add(tag);
    }
  }

  return {
    ok: true,
    data,
    summary: {
      noteCount: data.notes.length,
      groupCount: data.groups.length,
      tagCount: tagSet.size,
      attachmentCount: data.attachments?.length ?? 0,
      exportedAt: data.exportedAt,
    },
  };
}

export async function importStickyDiaryBackup(
  database: StickyDiaryDatabase,
  backup: StickyDiaryBackup,
  strategy: ImportConflictStrategy,
): Promise<{ notesImported: number; groupsImported: number }> {
  let notesImported = 0;
  let groupsImported = 0;

  await database.transaction(
    'rw',
    [database.notes, database.groups, database.importanceLevels, database.attachments, database.settings],
    async () => {
      if (strategy === 'replace-all') {
        await database.notes.clear();
        await database.groups.clear();
        await database.importanceLevels.clear();
        await database.attachments.clear();

        if (backup.importanceLevels.length > 0) {
          await database.importanceLevels.bulkPut(backup.importanceLevels);
        }
        if (backup.groups.length > 0) {
          await database.groups.bulkPut(backup.groups);
          groupsImported = backup.groups.length;
        }
        if (backup.notes.length > 0) {
          await database.notes.bulkPut(backup.notes);
          notesImported = backup.notes.length;
        }
        if (backup.attachments && backup.attachments.length > 0) {
          const blobs: Attachment[] = backup.attachments.map((att) => ({
            id: att.id,
            noteId: att.noteId,
            name: att.name,
            mimeType: att.mimeType,
            size: att.size,
            blob: dataUrlToBlob(att.dataUrl, att.mimeType),
            createdAt: att.createdAt,
          }));
          await database.attachments.bulkPut(blobs);
        }
        if (backup.settings && Object.keys(backup.settings).length > 0) {
          const current = (await database.settings.get('app')) ?? DEFAULT_SETTINGS;
          await database.settings.put({
            ...current,
            ...(backup.settings as Partial<typeof DEFAULT_SETTINGS>),
            id: 'app',
            seeded: true,
          });
        }
        return;
      }

      // Merge strategies: skip-existing or overwrite-newer
      for (const level of backup.importanceLevels) {
        const existing = await database.importanceLevels.get(level.id);
        if (!existing || strategy === 'overwrite-newer') {
          await database.importanceLevels.put(level);
        }
      }

      for (const group of backup.groups) {
        const existing = await database.groups.get(group.id);
        if (!existing) {
          await database.groups.put(group);
          groupsImported += 1;
        } else if (strategy === 'overwrite-newer' && group.updatedAt > existing.updatedAt) {
          await database.groups.put(group);
          groupsImported += 1;
        }
      }

      const importedNoteIds = new Set<string>();
      for (const note of backup.notes) {
        const existing = await database.notes.get(note.id);
        if (!existing) {
          await database.notes.put(note);
          notesImported += 1;
          importedNoteIds.add(note.id);
        } else if (strategy === 'overwrite-newer' && note.updatedAt > existing.updatedAt) {
          await database.notes.put(note);
          notesImported += 1;
          importedNoteIds.add(note.id);
        }
      }

      for (const att of backup.attachments ?? []) {
        if (importedNoteIds.has(att.noteId)) {
          await database.attachments.put({
            id: att.id,
            noteId: att.noteId,
            name: att.name,
            mimeType: att.mimeType,
            size: att.size,
            blob: dataUrlToBlob(att.dataUrl, att.mimeType),
            createdAt: att.createdAt,
          });
        }
      }
    },
  );

  return { notesImported, groupsImported };
}

export async function createStickyDiaryZipBlob(
  database: StickyDiaryDatabase,
  options: ExportScopeOptions = { scope: 'all' },
): Promise<{ blob: Blob; backup: StickyDiaryBackup }> {
  const backup = await exportStickyDiaryBackup(database, options);
  const zip = new JSZip();
  zip.file('stickydiary-backup.json', JSON.stringify(backup, null, 2));
  zip.file(
    'backup-info.json',
    JSON.stringify(
      {
        app: 'StickyDiary',
        exportedAt: backup.exportedAt,
        noteCount: backup.notes.length,
        groupCount: backup.groups.length,
        attachmentCount: backup.attachments?.length ?? 0,
      },
      null,
      2,
    ),
  );
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { blob, backup };
}

export async function parseZipOrJsonBackup(input: Blob | File | string): Promise<BackupParseResult> {
  if (typeof input === 'string') {
    return parseAndValidateBackup(input);
  }

  const name = 'name' in input && typeof input.name === 'string' ? input.name.toLowerCase() : '';
  const isZipType =
    name.endsWith('.zip') ||
    input.type === 'application/zip' ||
    input.type === 'application/x-zip-compressed';

  if (isZipType) {
    try {
      const buffer = await input.arrayBuffer();
      const zip = await JSZip.loadAsync(buffer);
      const primaryEntry =
        zip.file('stickydiary-backup.json') ??
        Object.values(zip.files).find(
          (f) => !f.dir && f.name.endsWith('.json') && !f.name.endsWith('backup-info.json'),
        );
      if (!primaryEntry) {
        return { ok: false, error: 'Zip archive does not contain a StickyDiary backup JSON file.' };
      }
      const jsonText = await primaryEntry.async('string');
      return parseAndValidateBackup(jsonText);
    } catch {
      return { ok: false, error: 'Could not read or decompress the selected .zip backup file.' };
    }
  }

  try {
    const text = await input.text();
    // If someone uploaded a zip with wrong extension/mime, check PK magic header
    if (text.startsWith('PK')) {
      const buffer = await input.arrayBuffer();
      const zip = await JSZip.loadAsync(buffer);
      const entry =
        zip.file('stickydiary-backup.json') ??
        Object.values(zip.files).find(
          (f) => !f.dir && f.name.endsWith('.json') && !f.name.endsWith('backup-info.json'),
        );
      if (entry) {
        return parseAndValidateBackup(await entry.async('string'));
      }
    }
    return parseAndValidateBackup(text);
  } catch {
    return { ok: false, error: 'Could not read the selected backup file.' };
  }
}

