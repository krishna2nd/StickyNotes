import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  Attachment,
  Group,
  ImportanceLevel,
  Note,
} from '../types/models';

export class StickyDiaryDatabase extends Dexie {
  notes!: Table<Note, string>;
  groups!: Table<Group, string>;
  importanceLevels!: Table<ImportanceLevel, string>;
  attachments!: Table<Attachment, string>;
  settings!: Table<AppSettings, string>;

  constructor(name = 'StickyDiaryDB') {
    super(name);

    this.version(1).stores({
      notes: 'id, groupId, importanceId, type, pinned, archived, updatedAt, *tags, url',
      groups: 'id, order, updatedAt',
      importanceLevels: 'id, rank',
      attachments: 'id, noteId, createdAt',
      settings: 'id',
    });

    this.version(2)
      .stores({
        notes: 'id, groupId, importanceId, type, contentType, pinned, archived, updatedAt, *tags, url',
        groups: 'id, order, updatedAt',
        importanceLevels: 'id, rank',
        attachments: 'id, noteId, createdAt',
        settings: 'id',
      })
      .upgrade((tx) => {
        return tx
          .table<Note, string>('notes')
          .toCollection()
          .modify((note) => {
            if (!note.contentType) {
              note.contentType = 'markdown';
            }
          });
      });

    this.version(3)
      .stores({
        notes:
          'id, groupId, importanceId, type, contentType, pinned, archived, deletedAt, updatedAt, *tags, url',
        groups: 'id, order, updatedAt',
        importanceLevels: 'id, rank',
        attachments: 'id, noteId, createdAt',
        settings: 'id',
      })
      .upgrade((tx) => {
        return tx
          .table<Note, string>('notes')
          .toCollection()
          .modify((note) => {
            if (note.deletedAt === undefined) {
              note.deletedAt = null;
            }
          });
      });
  }
}

export const db = new StickyDiaryDatabase();

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
    try {
      const already = await navigator.storage.persisted();
      if (already) {
        return true;
      }
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
