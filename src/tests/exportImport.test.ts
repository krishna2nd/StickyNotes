import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { StickyDiaryDatabase } from '../db/database';
import { GroupsRepository, NotesRepository } from '../db/repositories';
import {
  createStickyDiaryZipBlob,
  exportStickyDiaryBackup,
  importStickyDiaryBackup,
  parseAndValidateBackup,
  parseZipOrJsonBackup,
} from '../utils/exportImport';

describe('Export / Import & Zod Validation', () => {
  let dbA: StickyDiaryDatabase;
  let dbB: StickyDiaryDatabase;

  beforeEach(() => {
    dbA = new StickyDiaryDatabase(`StickyDiaryExportA-${Math.random()}`);
    dbB = new StickyDiaryDatabase(`StickyDiaryExportB-${Math.random()}`);
  });

  it('rejects malformed JSON and invalid StickyDiary schemas', () => {
    const badJson = parseAndValidateBackup('{ not valid json');
    expect(badJson.ok).toBe(false);

    const wrongSchema = parseAndValidateBackup(
      JSON.stringify({ app: 'OtherApp', schemaVersion: 1, groups: [], notes: [] }),
    );
    expect(wrongSchema.ok).toBe(false);
  });

  it('exports, wipes, and restores identical notes and groups in a single transaction', async () => {
    const groupsA = new GroupsRepository(dbA);
    const notesA = new NotesRepository(dbA);

    const grp = await groupsA.create('Research', '#13c2c2');
    const note = await notesA.create({
      title: 'Offline Architecture',
      body: 'IndexedDB works completely offline.',
      importanceId: 'high',
      groupId: grp.id,
      tags: ['offline', 'dexie'],
    });

    const backup = await exportStickyDiaryBackup(dbA, { scope: 'all' });
    const parsed = parseAndValidateBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.summary.noteCount).toBe(1);
    expect(parsed.summary.groupCount).toBe(1);
    expect(parsed.summary.tagCount).toBe(2);

    await importStickyDiaryBackup(dbB, parsed.data, 'replace-all');

    const restoredGroups = await dbB.groups.toArray();
    const restoredNotes = await dbB.notes.toArray();
    expect(restoredGroups).toHaveLength(1);
    expect(restoredGroups[0].color).toBe('#13c2c2');
    expect(restoredNotes).toHaveLength(1);
    expect(restoredNotes[0].id).toBe(note.id);
    expect(restoredNotes[0].tags).toEqual(['offline', 'dexie']);
  });

  it('round-trips a zipped backup archive through JSZip and Zod validation', async () => {
    const notesA = new NotesRepository(dbA);
    const created = await notesA.create({ title: 'Zipped Note', body: '- [ ] Pack zip' });
    const { blob } = await createStickyDiaryZipBlob(dbA, { scope: 'all' });
    const zipBlob = new Blob([await blob.arrayBuffer()], { type: 'application/zip' });

    const parsed = await parseZipOrJsonBackup(zipBlob);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.summary.noteCount).toBe(1);
    await importStickyDiaryBackup(dbB, parsed.data, 'replace-all');
    expect((await dbB.notes.get(created.id))?.title).toBe('Zipped Note');
  });

  it('supports skip-existing and overwrite-newer merge strategies', async () => {
    const notesA = new NotesRepository(dbA);
    const created = await notesA.create({ title: 'Original Title', body: 'v1' });
    const backup = await exportStickyDiaryBackup(dbA, { scope: 'all' });

    // Seed dbB with older version of the same note ID
    await dbB.notes.put({ ...created, title: 'Older Title', updatedAt: created.updatedAt - 10_000 });

    await importStickyDiaryBackup(dbB, backup, 'skip-existing');
    expect((await dbB.notes.get(created.id))?.title).toBe('Older Title');

    await importStickyDiaryBackup(dbB, backup, 'overwrite-newer');
    expect((await dbB.notes.get(created.id))?.title).toBe('Original Title');
  });
});
