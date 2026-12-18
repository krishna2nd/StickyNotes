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

  it('creates, updates, and deletes notes', async () => {
    const created = await notesRepo.create({
      title: 'Test Note',
      body: 'Body content',
      importanceId: 'high',
      tags: ['work'],
    });
    expect(created.id).toBeTruthy();
    expect(created.contentType).toBe('markdown');

    const updated = await notesRepo.update(created.id, { pinned: true, title: 'Updated Note' });
    expect(updated?.pinned).toBe(true);
    expect(updated?.title).toBe('Updated Note');

    await notesRepo.remove(created.id);
    const afterDelete = await notesRepo.getById(created.id);
    expect(afterDelete).toBeUndefined();
  });

  it('handles group deletion with move-to-inbox and delete-notes strategies', async () => {
    const grpA = await groupsRepo.create('Trading', '#722ed1');
    const grpB = await groupsRepo.create('Temp', '#ff4d4f');

    const noteA = await notesRepo.create({ title: 'Note A', groupId: grpA.id });
    const noteB = await notesRepo.create({ title: 'Note B', groupId: grpB.id });

    await groupsRepo.remove(grpA.id, 'move-to-inbox');
    const reloadedA = await notesRepo.getById(noteA.id);
    expect(reloadedA?.groupId).toBeNull();

    await groupsRepo.remove(grpB.id, 'delete-notes');
    const reloadedB = await notesRepo.getById(noteB.id);
    expect(reloadedB).toBeUndefined();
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
