import type {
  AppSettings,
  Attachment,
  Group,
  ImportanceLevel,
  Note,
} from '../types/models';
import { db, type StickyDiaryDatabase } from './database';
import { DEFAULT_IMPORTANCE_LEVELS, DEFAULT_SETTINGS } from './seed';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export class NotesRepository {
  constructor(private readonly database: StickyDiaryDatabase = db) {}

  async getAll(): Promise<Note[]> {
    return this.database.notes.toArray();
  }

  async getById(id: string): Promise<Note | undefined> {
    return this.database.notes.get(id);
  }

  async findByUrl(url: string): Promise<Note | undefined> {
    const trimmed = url.trim();
    if (!trimmed) return undefined;
    return this.database.notes.where('url').equals(trimmed).first();
  }

  async create(
    input: Omit<Partial<Note>, 'id' | 'createdAt' | 'updatedAt'> & {
      title?: string;
      body?: string;
    },
  ): Promise<Note> {
    const now = Date.now();
    const count = await this.database.notes.count();
    const note: Note = {
      id: createId('note'),
      type: input.type ?? 'note',
      contentType: input.contentType ?? 'markdown',
      title: input.title ?? '',
      body: input.body ?? '',
      importanceId: input.importanceId ?? 'none',
      groupId: input.groupId ?? null,
      tags: input.tags ?? [],
      pinned: input.pinned ?? false,
      archived: input.archived ?? false,
      favourite: input.favourite ?? false,
      read: input.read ?? false,
      url: input.url ?? '',
      favicon: input.favicon ?? '',
      excerpt: input.excerpt ?? '',
      readingTimeMin: input.readingTimeMin ?? 0,
      articleHtml: input.articleHtml,
      mediaUrls: input.mediaUrls,
      reminderAt: input.reminderAt ?? null,
      deletedAt: input.deletedAt ?? null,
      customWidth: input.customWidth ?? null,
      customHeight: input.customHeight ?? null,
      order: input.order ?? count,
      createdAt: now,
      updatedAt: now,
    };
    await this.database.notes.add(note);
    return note;
  }

  async update(id: string, patch: Partial<Omit<Note, 'id' | 'createdAt'>>): Promise<Note | undefined> {
    const existing = await this.database.notes.get(id);
    if (!existing) return undefined;
    const updated: Note = {
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    };
    await this.database.notes.put(updated);
    return updated;
  }

  async moveToBin(id: string): Promise<Note | undefined> {
    return this.update(id, {
      deletedAt: Date.now(),
      pinned: false,
    });
  }

  async restoreFromBin(id: string): Promise<Note | undefined> {
    return this.update(id, {
      deletedAt: null,
    });
  }

  async restoreAllFromBin(): Promise<number> {
    const all = await this.database.notes.toArray();
    const binned = all.filter((n) => n.deletedAt != null);
    if (binned.length === 0) return 0;
    const now = Date.now();
    await this.database.transaction('rw', this.database.notes, async () => {
      for (const note of binned) {
        await this.database.notes.update(note.id, { deletedAt: null, updatedAt: now });
      }
    });
    return binned.length;
  }

  async emptyBin(): Promise<number> {
    const all = await this.database.notes.toArray();
    const binned = all.filter((n) => n.deletedAt != null);
    if (binned.length === 0) return 0;
    await this.database.transaction('rw', [this.database.notes, this.database.attachments], async () => {
      for (const note of binned) {
        await this.database.attachments.where('noteId').equals(note.id).delete();
        await this.database.notes.delete(note.id);
      }
    });
    return binned.length;
  }

  async remove(id: string): Promise<void> {
    await this.database.transaction('rw', [this.database.notes, this.database.attachments], async () => {
      await this.database.attachments.where('noteId').equals(id).delete();
      await this.database.notes.delete(id);
    });
  }

  async reorder(orderedIds: string[]): Promise<void> {
    const now = Date.now();
    await this.database.transaction('rw', this.database.notes, async () => {
      for (let i = 0; i < orderedIds.length; i += 1) {
        await this.database.notes.update(orderedIds[i], { order: i, updatedAt: now });
      }
    });
  }
}

export class GroupsRepository {
  constructor(private readonly database: StickyDiaryDatabase = db) {}

  async getAll(): Promise<Group[]> {
    return this.database.groups.orderBy('order').toArray();
  }

  async create(name: string, color: string): Promise<Group> {
    const now = Date.now();
    const count = await this.database.groups.count();
    const group: Group = {
      id: createId('grp'),
      name: name.trim() || 'Untitled Group',
      color,
      order: count,
      createdAt: now,
      updatedAt: now,
    };
    await this.database.groups.add(group);
    return group;
  }

  async update(id: string, patch: Partial<Pick<Group, 'name' | 'color' | 'order'>>): Promise<Group | undefined> {
    const existing = await this.database.groups.get(id);
    if (!existing) return undefined;
    const updated: Group = {
      ...existing,
      ...patch,
      updatedAt: Date.now(),
    };
    await this.database.groups.put(updated);
    return updated;
  }

  async reorder(orderedIds: string[]): Promise<void> {
    const now = Date.now();
    await this.database.transaction('rw', this.database.groups, async () => {
      for (let i = 0; i < orderedIds.length; i += 1) {
        await this.database.groups.update(orderedIds[i], { order: i, updatedAt: now });
      }
    });
  }

  async remove(id: string, strategy: 'move-to-inbox' | 'delete-notes'): Promise<void> {
    await this.database.transaction(
      'rw',
      [this.database.groups, this.database.notes, this.database.attachments],
      async () => {
        const now = Date.now();
        if (strategy === 'delete-notes') {
          await this.database.notes
            .where('groupId')
            .equals(id)
            .modify({ groupId: null, deletedAt: now, pinned: false, updatedAt: now });
        } else {
          await this.database.notes
            .where('groupId')
            .equals(id)
            .modify({ groupId: null, updatedAt: now });
        }
        await this.database.groups.delete(id);
      },
    );
  }
}

export class ImportanceRepository {
  constructor(private readonly database: StickyDiaryDatabase = db) {}

  async getAll(): Promise<ImportanceLevel[]> {
    const items = await this.database.importanceLevels.orderBy('rank').toArray();
    return items.length > 0 ? items : DEFAULT_IMPORTANCE_LEVELS;
  }

  async saveAll(levels: ImportanceLevel[]): Promise<void> {
    await this.database.transaction('rw', this.database.importanceLevels, async () => {
      await this.database.importanceLevels.clear();
      await this.database.importanceLevels.bulkPut(levels);
    });
  }

  async updateLevel(id: string, patch: Partial<Pick<ImportanceLevel, 'label' | 'color' | 'glyph'>>): Promise<void> {
    await this.database.importanceLevels.update(id, patch);
  }

  async addLevel(label: string, color: string, glyph = '🟣'): Promise<ImportanceLevel> {
    const existing = await this.getAll();
    const maxRank = existing.reduce((max, l) => Math.max(max, l.rank), 0);
    const id = createId('prio').toLowerCase().replace(/[^a-z0-9-]/g, '');
    const level: ImportanceLevel = {
      id,
      label: label.trim() || 'Custom',
      color,
      glyph: glyph.trim() || '🟣',
      rank: maxRank + 1,
    };
    await this.database.importanceLevels.put(level);
    return level;
  }

  async removeLevel(id: string): Promise<void> {
    await this.database.importanceLevels.delete(id);
  }
}

export class AttachmentsRepository {
  constructor(private readonly database: StickyDiaryDatabase = db) {}

  async getForNote(noteId: string): Promise<Attachment[]> {
    return this.database.attachments.where('noteId').equals(noteId).toArray();
  }

  async add(noteId: string, file: { name: string; type: string; size: number; blob: Blob }): Promise<Attachment> {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`Attachment "${file.name}" exceeds the 5 MB limit.`);
    }
    const attachment: Attachment = {
      id: createId('att'),
      noteId,
      name: file.name || 'image.png',
      mimeType: file.type || 'image/png',
      size: file.size,
      blob: file.blob,
      createdAt: Date.now(),
    };
    await this.database.attachments.add(attachment);
    return attachment;
  }

  async remove(id: string): Promise<void> {
    await this.database.attachments.delete(id);
  }
}

export class SettingsRepository {
  constructor(private readonly database: StickyDiaryDatabase = db) {}

  async get(): Promise<AppSettings> {
    const found = await this.database.settings.get('app');
    return found ?? DEFAULT_SETTINGS;
  }

  async update(patch: Partial<Omit<AppSettings, 'id'>>): Promise<AppSettings> {
    const current = await this.get();
    const next: AppSettings = {
      ...current,
      ...patch,
      id: 'app',
    };
    await this.database.settings.put(next);
    return next;
  }
}

export const NotesRepo = new NotesRepository();
export const GroupsRepo = new GroupsRepository();
export const ImportanceRepo = new ImportanceRepository();
export const AttachmentsRepo = new AttachmentsRepository();
export const SettingsRepo = new SettingsRepository();
