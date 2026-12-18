import { describe, expect, it } from 'vitest';
import { DEFAULT_IMPORTANCE_LEVELS } from '../db/seed';
import type { Note } from '../types/models';
import { getNoteCardPalette } from '../utils/color';
import { estimateReadingTimeMin, findDuplicateUrlNote, normalizeUrl } from '../utils/reading';
import { filterNotes, getHighlightSegments, groupNotesForDiary, sortNotes } from '../utils/search';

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
});
