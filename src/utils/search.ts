import type { ImportanceLevel, Note, NoteType, SortOption } from '../types/models';

export interface NoteFilterCriteria {
  activeTab: string;
  searchQuery: string;
  importanceId: string | null;
  tag: string | null;
  type: NoteType | null;
  dateRange: [number, number] | null;
  readLaterFilter: 'all' | 'unread' | 'read' | 'favourite';
}

export interface DiaryBucket {
  key: 'today' | 'yesterday' | 'this-week' | 'earlier';
  label: string;
  notes: Note[];
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export function matchesSearchQuery(note: Note, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystacks = [
    note.title,
    note.body,
    note.excerpt,
    note.url,
    ...note.tags,
  ];
  return haystacks.some((item) => item && item.toLowerCase().includes(q));
}

export function filterNotes(notes: Note[], criteria: NoteFilterCriteria): Note[] {
  const { activeTab, searchQuery, importanceId, tag, type, dateRange, readLaterFilter } = criteria;

  return notes.filter((note) => {
    if (activeTab === 'archive') {
      if (!note.archived) return false;
    } else {
      if (note.archived) return false;

      if (activeTab === 'inbox') {
        if (note.groupId !== null || note.type === 'link') return false;
      } else if (activeTab === 'read-later') {
        if (note.type !== 'link') return false;
        if (readLaterFilter === 'unread' && note.read) return false;
        if (readLaterFilter === 'read' && !note.read) return false;
        if (readLaterFilter === 'favourite' && !note.favourite) return false;
      } else if (activeTab === 'clips') {
        if (note.type !== 'clip') return false;
      } else if (activeTab !== 'all') {
        if (note.groupId !== activeTab) return false;
      }
    }

    if (importanceId && note.importanceId !== importanceId) return false;
    if (tag && !note.tags.includes(tag)) return false;
    if (type && note.type !== type) return false;

    if (dateRange) {
      const [startMs, endMs] = dateRange;
      if (note.updatedAt < startMs || note.updatedAt > endMs) return false;
    }

    return matchesSearchQuery(note, searchQuery);
  });
}

export function sortNotes(
  notes: Note[],
  sortBy: SortOption,
  importanceLevels: ImportanceLevel[],
): Note[] {
  const rankMap = new Map<string, number>();
  for (const level of importanceLevels) {
    rankMap.set(level.id, level.rank);
  }

  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }

    switch (sortBy) {
      case 'createdAt':
        return b.createdAt - a.createdAt;
      case 'importance': {
        const rankA = rankMap.get(a.importanceId) ?? 999;
        const rankB = rankMap.get(b.importanceId) ?? 999;
        if (rankA !== rankB) return rankA - rankB;
        return b.updatedAt - a.updatedAt;
      }
      case 'manual': {
        if (a.order !== b.order) return a.order - b.order;
        return b.updatedAt - a.updatedAt;
      }
      case 'updatedAt':
      default:
        return b.updatedAt - a.updatedAt;
    }
  });
}

export function groupNotesForDiary(notes: Note[], nowMs = Date.now()): DiaryBucket[] {
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 86_400_000 * 6;

  const buckets: DiaryBucket[] = [
    { key: 'today', label: 'Today', notes: [] },
    { key: 'yesterday', label: 'Yesterday', notes: [] },
    { key: 'this-week', label: 'This week', notes: [] },
    { key: 'earlier', label: 'Earlier', notes: [] },
  ];

  for (const note of notes) {
    const ts = note.updatedAt;
    if (ts >= startOfToday) {
      buckets[0].notes.push(note);
    } else if (ts >= startOfYesterday) {
      buckets[1].notes.push(note);
    } else if (ts >= startOfWeek) {
      buckets[2].notes.push(note);
    } else {
      buckets[3].notes.push(note);
    }
  }

  return buckets.filter((bucket) => bucket.notes.length > 0);
}

export function getHighlightSegments(text: string, query: string): HighlightSegment[] {
  const q = query.trim();
  if (!q || !text) {
    return [{ text, match: false }];
  }
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const foundAt = lowerText.indexOf(lowerQ, cursor);
    if (foundAt === -1) {
      segments.push({ text: text.slice(cursor), match: false });
      break;
    }
    if (foundAt > cursor) {
      segments.push({ text: text.slice(cursor, foundAt), match: false });
    }
    segments.push({ text: text.slice(foundAt, foundAt + q.length), match: true });
    cursor = foundAt + q.length;
  }

  return segments;
}

export function getTabNoteCounts(notes: Note[], groupIds: string[]): Record<string, number> {
  const counts: Record<string, number> = {
    all: 0,
    inbox: 0,
    'read-later': 0,
    clips: 0,
    archive: 0,
  };
  for (const id of groupIds) {
    counts[id] = 0;
  }

  for (const note of notes) {
    if (note.archived) {
      counts.archive += 1;
      continue;
    }
    counts.all += 1;
    if (note.type === 'link') {
      counts['read-later'] += 1;
    }
    if (note.type === 'clip') {
      counts.clips += 1;
    }
    if (note.groupId === null && note.type !== 'link') {
      counts.inbox += 1;
    } else if (note.groupId && counts[note.groupId] !== undefined) {
      counts[note.groupId] += 1;
    }
  }

  return counts;
}
