import { describe, expect, it } from 'vitest';
import { DEFAULT_IMPORTANCE_LEVELS } from '../db/seed';
import type { Note } from '../types/models';
import { shouldRunDailyBackup } from '../services/googleDriveBackup';
import { getNoteCardPalette } from '../utils/color';
import { estimateReadingTimeMin, findDuplicateUrlNote, normalizeUrl } from '../utils/reading';
import {
  calculateDiaryStreak,
  filterNotes,
  getChecklistProgress,
  getHighlightSegments,
  getLocalDateKey,
  getTabNoteCounts,
  groupNotesForDiary,
  sortNotes,
} from '../utils/search';

const makeNote = (overrides: Partial<Note>): Note => ({
  id: 'n1',
  type: 'note',
  contentType: 'markdown',
  title: 'Sample',
  body: 'Body',
  importanceId: 'medium',
  groupId: null,
  tags: [],
  pinned: false,
  archived: false,
  favourite: false,
  read: false,
  url: '',
  favicon: '',
  excerpt: '',
  readingTimeMin: 0,
  reminderAt: null,
  deletedAt: null,
  order: 0,
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

describe('Search, Sorting, Diary & Color Utilities', () => {
  it('keeps pinned notes first regardless of sort mode', () => {
    const unpinnedNewer = makeNote({ id: 'a', pinned: false, updatedAt: 5000, importanceId: 'critical' });
    const pinnedOlder = makeNote({ id: 'b', pinned: true, updatedAt: 1000, importanceId: 'low' });

    const sortedByDate = sortNotes([unpinnedNewer, pinnedOlder], 'updatedAt', DEFAULT_IMPORTANCE_LEVELS);
    expect(sortedByDate[0].id).toBe('b');

    const sortedByImportance = sortNotes([unpinnedNewer, pinnedOlder], 'importance', DEFAULT_IMPORTANCE_LEVELS);
    expect(sortedByImportance[0].id).toBe('b');
  });

  it('filters tabs, tags, importance, and search query', () => {
    const notes = [
      makeNote({ id: '1', groupId: 'g1', title: 'Alpha Plan', tags: ['alpha'], importanceId: 'high' }),
      makeNote({ id: '2', groupId: null, title: 'Inbox Item', tags: ['beta'], importanceId: 'low' }),
      makeNote({ id: '3', type: 'link', title: 'Read Later Link', url: 'https://example.com/post', read: false }),
      makeNote({ id: '4', archived: true, title: 'Archived Note' }),
    ];

    const inbox = filterNotes(notes, {
      activeTab: 'inbox',
      searchQuery: '',
      importanceId: null,
      tag: null,
      type: null,
      dateRange: null,
      readLaterFilter: 'all',
    });
    expect(inbox.map((n) => n.id)).toEqual(['2']);

    const searchRes = filterNotes(notes, {
      activeTab: 'all',
      searchQuery: 'example.com',
      importanceId: null,
      tag: null,
      type: null,
      dateRange: null,
      readLaterFilter: 'unread',
    });
    expect(searchRes.map((n) => n.id)).toEqual(['3']);
  });

  it('classifies Today, Yesterday, This week, and Earlier in Diary view', () => {
    const now = new Date(2026, 5, 15, 14, 0, 0).getTime();
    const startOfToday = new Date(2026, 5, 15, 0, 0, 0).getTime();
    const notes = [
      makeNote({ id: 't', updatedAt: startOfToday + 3600_000 }),
      makeNote({ id: 'y', updatedAt: startOfToday - 3600_000 }),
      makeNote({ id: 'w', updatedAt: startOfToday - 86_400_000 * 3 }),
      makeNote({ id: 'e', updatedAt: startOfToday - 86_400_000 * 20 }),
    ];

    const buckets = groupNotesForDiary(notes, now);
    expect(buckets.map((b) => b.key)).toEqual(['today', 'yesterday', 'this-week', 'earlier']);
  });

  it('handles URL normalization, duplicate detection, reading time, and highlights', () => {
    expect(normalizeUrl('https://Example.com/article/#top')).toBe('https://example.com/article');
    const existing = makeNote({ id: 'dup', url: 'https://example.com/article/' });
    expect(findDuplicateUrlNote([existing], 'https://example.com/article#section')?.id).toBe('dup');
    expect(estimateReadingTimeMin('word '.repeat(450))).toBe(3);

    const segs = getHighlightSegments('Friday Trading Strategy', 'trading');
    expect(segs).toEqual([
      { text: 'Friday ', match: false },
      { text: 'Trading', match: true },
      { text: ' Strategy', match: false },
    ]);
  });

  it('produces dark-surface readable sticky note palette in Pure Dark mode', () => {
    const darkPalette = getNoteCardPalette('#fadb14', true, 0.2);
    expect(darkPalette.text).toBe('#eceff4');
    expect(darkPalette.background).not.toBe('#fadb14');
  });

  it('isolates binned notes into Bin tab and calculates counts accurately', () => {
    const notes = [
      makeNote({ id: 'active-1', groupId: 'g1' }),
      makeNote({ id: 'binned-1', groupId: 'g1', deletedAt: 5000 }),
    ];

    const counts = getTabNoteCounts(notes, ['g1']);
    expect(counts.all).toBe(1);
    expect(counts.g1).toBe(1);
    expect(counts.bin).toBe(1);

    const allTab = filterNotes(notes, {
      activeTab: 'all',
      searchQuery: '',
      importanceId: null,
      tag: null,
      type: null,
      dateRange: null,
      readLaterFilter: 'all',
    });
    expect(allTab.map((n) => n.id)).toEqual(['active-1']);

    const binTab = filterNotes(notes, {
      activeTab: 'bin',
      searchQuery: '',
      importanceId: null,
      tag: null,
      type: null,
      dateRange: null,
      readLaterFilter: 'all',
    });
    expect(binTab.map((n) => n.id)).toEqual(['binned-1']);
  });

  it('computes checklist progress, diary streak, and daily Drive backup schedule', () => {
    expect(getChecklistProgress('- [x] Done\n- [ ] Todo\n- [X] Done 2')).toEqual({
      total: 3,
      done: 2,
    });

    const todayNoon = new Date(2026, 11, 18, 12, 0, 0).getTime();
    const yesterdayNoon = todayNoon - 86_400_000;
    const notes = [
      makeNote({ id: 'd1', createdAt: todayNoon, updatedAt: todayNoon }),
      makeNote({ id: 'd2', createdAt: yesterdayNoon, updatedAt: yesterdayNoon }),
    ];
    expect(calculateDiaryStreak(notes, todayNoon)).toBe(2);

    const todayKey = getLocalDateKey(todayNoon);
    expect(
      shouldRunDailyBackup(
        {
          googleDriveConnected: true,
          googleDriveAutoDailyBackup: true,
          lastDriveBackupDate: null,
        },
        todayNoon,
      ),
    ).toBe(true);
    expect(
      shouldRunDailyBackup(
        {
          googleDriveConnected: true,
          googleDriveAutoDailyBackup: true,
          lastDriveBackupDate: todayKey,
        },
        todayNoon,
      ),
    ).toBe(false);
  });
});
