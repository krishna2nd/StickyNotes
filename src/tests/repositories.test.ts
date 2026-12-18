import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { StickyDiaryDatabase } from '../db/database';
import {
  AttachmentsRepository,
  GroupsRepository,
  MAX_ATTACHMENT_BYTES,
  NotesRepository,
  SettingsRepository,
} from '../db/repositories';

describe('StickyDiary Repositories', () => {
  let testDb: StickyDiaryDatabase;
  let notesRepo: NotesRepository;
  let groupsRepo: GroupsRepository;
  let attachmentsRepo: AttachmentsRepository;
  let settingsRepo: SettingsRepository;

  beforeEach(async () => {
    testDb = new StickyDiaryDatabase(`StickyDiaryTest-${Math.random()}`);
    notesRepo = new NotesRepository(testDb);
    groupsRepo = new GroupsRepository(testDb);
    attachmentsRepo = new AttachmentsRepository(testDb);
    settingsRepo = new SettingsRepository(testDb);
  });

  it('moves notes to Bin, restores them, and clears Bin manually', async () => {
    const created = await notesRepo.create({
      title: 'Test Note',
      body: 'Body content',
      importanceId: 'high',
      tags: ['work'],
      pinned: true,
    });
    expect(created.id).toBeTruthy();
    expect(created.contentType).toBe('markdown');
    expect(created.deletedAt).toBeNull();

    const updated = await notesRepo.update(created.id, { title: 'Updated Note' });
    expect(updated?.title).toBe('Updated Note');

    const binned = await notesRepo.moveToBin(created.id);
    expect(binned?.deletedAt).not.toBeNull();
    expect(binned?.pinned).toBe(false);

    const restored = await notesRepo.restoreFromBin(created.id);
    expect(restored?.deletedAt).toBeNull();

    await notesRepo.moveToBin(created.id);
    const emptiedCount = await notesRepo.emptyBin();
    expect(emptiedCount).toBe(1);

    const afterEmpty = await notesRepo.getById(created.id);
    expect(afterEmpty).toBeUndefined();
  });

  it('reorders notes cleanly', async () => {
    const n1 = await notesRepo.create({ title: 'One' });
    const n2 = await notesRepo.create({ title: 'Two' });
    const n3 = await notesRepo.create({ title: 'Three' });

    await notesRepo.reorder([n3.id, n1.id, n2.id]);
    expect((await notesRepo.getById(n3.id))?.order).toBe(0);
    expect((await notesRepo.getById(n1.id))?.order).toBe(1);
    expect((await notesRepo.getById(n2.id))?.order).toBe(2);
  });

  it('handles group deletion with move-to-inbox and move-to-bin strategies', async () => {
    const grpA = await groupsRepo.create('Trading', '#722ed1');
    const grpB = await groupsRepo.create('Temp', '#ff4d4f');

    const noteA = await notesRepo.create({ title: 'Note A', groupId: grpA.id });
    const noteB = await notesRepo.create({ title: 'Note B', groupId: grpB.id });

    await groupsRepo.remove(grpA.id, 'move-to-inbox');
    const reloadedA = await notesRepo.getById(noteA.id);
    expect(reloadedA?.groupId).toBeNull();
    expect(reloadedA?.deletedAt).toBeNull();

    await groupsRepo.remove(grpB.id, 'delete-notes');
    const reloadedB = await notesRepo.getById(noteB.id);
    expect(reloadedB).toBeDefined();
    expect(reloadedB?.deletedAt).not.toBeNull();
    expect(reloadedB?.groupId).toBeNull();
  });

  it('enforces the 5 MB attachment size limit', async () => {
    const note = await notesRepo.create({ title: 'Media Note' });
    const smallBlob = new Blob(['hello'], { type: 'image/png' });
    const saved = await attachmentsRepo.add(note.id, {
      name: 'small.png',
      type: 'image/png',
      size: smallBlob.size,
      blob: smallBlob,
    });
    expect(saved.id).toBeTruthy();

    await expect(
      attachmentsRepo.add(note.id, {
        name: 'huge.png',
        type: 'image/png',
        size: MAX_ATTACHMENT_BYTES + 1,
        blob: smallBlob,
      }),
    ).rejects.toThrow(/5 MB/);
  });

  it('persists and updates user settings including bar visibility and defaultTab', async () => {
    const updated = await settingsRepo.update({
      themeMode: 'pure-dark',
      fontSize: 16,
      openOnStartup: false,
      showTopBar: false,
      showSearchBar: false,
      showTabsBar: false,
      showFilterBar: false,
      defaultTab: 'grp-friday-trade',
    });
    expect(updated.themeMode).toBe('pure-dark');
    expect(updated.fontSize).toBe(16);
    expect(updated.openOnStartup).toBe(false);
    expect(updated.showTopBar).toBe(false);
    expect(updated.showSearchBar).toBe(false);
    expect(updated.showTabsBar).toBe(false);
    expect(updated.showFilterBar).toBe(false);
    expect(updated.defaultTab).toBe('grp-friday-trade');

    const fetched = await settingsRepo.get();
    expect(fetched.themeMode).toBe('pure-dark');
    expect(fetched.showTabsBar).toBe(false);
    expect(fetched.defaultTab).toBe('grp-friday-trade');
  });
});
