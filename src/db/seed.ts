import type { AppSettings, CustomTheme, Group, ImportanceLevel, Note } from '../types/models';
import { db } from './database';

export const DEFAULT_IMPORTANCE_LEVELS: ImportanceLevel[] = [
  { id: 'critical', label: 'Critical', glyph: '🔴', color: '#ff4d4f', rank: 1 },
  { id: 'high', label: 'High', glyph: '🟠', color: '#fa8c16', rank: 2 },
  { id: 'medium', label: 'Medium', glyph: '🟡', color: '#fadb14', rank: 3 },
  { id: 'low', label: 'Low', glyph: '🟢', color: '#52c41a', rank: 4 },
  { id: 'info', label: 'Info', glyph: '🔵', color: '#1677ff', rank: 5 },
  { id: 'none', label: 'None', glyph: '⚪', color: '#8c8c8c', rank: 6 },
];

export const DEFAULT_CUSTOM_THEMES: CustomTheme[] = [
  {
    id: 'obsidian-night',
    name: 'Obsidian Night',
    isDark: true,
    bgBase: '#050507',
    bgContainer: '#0d0e12',
    bgElevated: '#15171e',
    colorPrimary: '#3b82f6',
    colorText: '#e6e8ef',
    borderColor: '#232632',
    noteTintStrength: 0.2,
  },
  {
    id: 'forest-ink',
    name: 'Forest Ink',
    isDark: true,
    bgBase: '#060a08',
    bgContainer: '#0d1410',
    bgElevated: '#141f19',
    colorPrimary: '#22c55e',
    colorText: '#e2efe7',
    borderColor: '#213329',
    noteTintStrength: 0.22,
  },
  {
    id: 'warm-paper',
    name: 'Warm Studio Paper',
    isDark: false,
    bgBase: '#f6f4ef',
    bgContainer: '#ffffff',
    bgElevated: '#fcfbf8',
    colorPrimary: '#1677ff',
    colorText: '#1f2328',
    borderColor: '#e4dfd5',
    noteTintStrength: 0.85,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  themeMode: 'light',
  activeCustomThemeId: null,
  customThemes: DEFAULT_CUSTOM_THEMES,
  fontFamily: 'Plus Jakarta Sans',
  fontSize: 14,
  handwritingNotes: false,
  openOnStartup: true,
  useAsNewTab: true,
  openAsPinnedTab: false,
  defaultTab: 'last-used',
  lastActiveTab: 'all',
  diaryView: false,
  sortBy: 'updatedAt',
  showTopBar: true,
  showSearchBar: true,
  showTabsBar: true,
  showFilterBar: true,
  googleDriveConnected: false,
  googleDriveEmail: null,
  googleDriveCustomClientId: null,
  googleDriveAutoDailyBackup: true,
  googleDriveBackupFileName: 'stickydiary-backup.zip',
  googleDriveBackupFileId: null,
  lastDriveBackupDate: null,
  lastDriveBackupAt: null,
  tagColors: {},
  seeded: false,
};

export function createSeedData(now = Date.now()): {
  groups: Group[];
  notes: Note[];
} {
  const workGroupId = 'grp-work-notes';
  const tradeGroupId = 'grp-friday-trade';
  const devGroupId = 'grp-engineering';

  const groups: Group[] = [
    {
      id: workGroupId,
      name: 'Daily Journal',
      color: '#1677ff',
      order: 0,
      createdAt: now - 86_400_000 * 3,
      updatedAt: now - 86_400_000 * 3,
    },
    {
      id: tradeGroupId,
      name: 'FridayTrade',
      color: '#722ed1',
      order: 1,
      createdAt: now - 86_400_000 * 2,
      updatedAt: now - 86_400_000 * 2,
    },
    {
      id: devGroupId,
      name: 'Specs & APIs',
      color: '#13c2c2',
      order: 2,
      createdAt: now - 86_400_000,
      updatedAt: now - 86_400_000,
    },
  ];

  const notes: Note[] = [
    {
      id: 'note-welcome-strategy',
      type: 'note',
      contentType: 'markdown',
      title: 'Friday Trading Strategy',
      body: `### Trade Taking Time\nThursday evening with 5-6 pts range CE, PE\n\n#### Friday Price Movements\n- VIX 13-14: Down first and then up — sidewise\n- Premium reduces over time; 5 pts opens around 3.5-4 and decays toward 2.5\n\n- [ ] Review pre-market VIX level at 09:05\n- [x] Check weekly expiry open interest\n- [ ] Log afternoon decay window (2:30 - 3:30 PM)`,
      importanceId: 'medium',
      groupId: tradeGroupId,
      tags: ['strategy', 'checklist'],
      pinned: true,
      archived: false,
      favourite: true,
      read: false,
      url: '',
      favicon: '',
      excerpt: '',
      readingTimeMin: 0,
      reminderAt: now + 86_400_000 * 2,
      deletedAt: null,
      order: 0,
      createdAt: now - 3_600_000 * 2,
      updatedAt: now - 1_800_000,
    },
    {
      id: 'note-weekly-sprint',
      type: 'note',
      contentType: 'html',
      title: 'Product Release Checklist',
      body: `<h3>Release Readiness</h3><p>Confirm all extension permissions and offline IndexedDB backup checks before tagging <strong>v1.0.0</strong>.</p><ul><li>Verify Brave MV3 manifest load from <code>dist/</code></li><li>Test JSON backup export &amp; restore round-trip</li><li>Confirm Pure Dark theme contrast across cards</li></ul>`,
      importanceId: 'high',
      groupId: workGroupId,
      tags: ['release', 'brave'],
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
      order: 1,
      createdAt: now - 86_400_000,
      updatedAt: now - 3_600_000 * 5,
    },
    {
      id: 'note-config-json',
      type: 'note',
      contentType: 'json',
      title: 'Extension Manifest & Backup Schema',
      body: JSON.stringify(
        {
          app: 'StickyDiary',
          storage: {
            engine: 'IndexedDB',
            library: 'Dexie',
            tables: ['notes', 'groups', 'importanceLevels', 'attachments', 'settings'],
          },
          features: {
            clipper: { readability: true, maxAttachmentMB: 5 },
            shortcuts: { popup: 'Ctrl+Shift+S', newNote: 'Ctrl+N' },
          },
        },
        null,
        2,
      ),
      importanceId: 'info',
      groupId: devGroupId,
      tags: ['schema', 'json'],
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
      order: 2,
      createdAt: now - 86_400_000 * 2,
      updatedAt: now - 86_400_000,
    },
    {
      id: 'note-clip-readability',
      type: 'clip',
      contentType: 'markdown',
      title: 'Local-First Software: You Own Your Data',
      body: `> Clipped excerpt from Ink & Switch essay on local-first architecture.\n\nLocal-first applications keep primary data on the user's device in IndexedDB or SQLite, enabling instant reads, full offline resilience, and user-owned backups.`,
      importanceId: 'low',
      groupId: devGroupId,
      tags: ['local-first', 'architecture'],
      pinned: false,
      archived: false,
      favourite: true,
      read: false,
      url: 'https://www.inkandswitch.com/local-first/',
      favicon: '',
      excerpt: 'Local-first ideals keep user data stored locally for instant performance and ownership.',
      readingTimeMin: 6,
      reminderAt: null,
      deletedAt: null,
      order: 3,
      createdAt: now - 86_400_000 * 3,
      updatedAt: now - 86_400_000 * 2,
    },
    {
      id: 'note-readlater-indexeddb',
      type: 'link',
      contentType: 'markdown',
      title: 'Using IndexedDB for Offline Web Extensions',
      body: `Saved for weekend reading: best practices for Dexie transactions, storage persistence grants, and storing Blob attachments safely inside Chromium extensions.`,
      importanceId: 'none',
      groupId: null,
      tags: ['indexeddb', 'reading'],
      pinned: false,
      archived: false,
      favourite: false,
      read: false,
      url: 'https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies',
      favicon: '',
      excerpt: 'Chrome Extensions storage architecture and quota limits for offline extensions.',
      readingTimeMin: 4,
      articleHtml: `<article><h2>Storage and Cookies in MV3 Extensions</h2><p>Extensions can persist structured documents and binary blobs locally in IndexedDB without blocking the UI thread. Requesting <code>unlimitedStorage</code> and <code>navigator.storage.persist()</code> helps protect user notebooks against browser eviction.</p></article>`,
      reminderAt: null,
      deletedAt: null,
      order: 4,
      createdAt: now - 86_400_000 * 4,
      updatedAt: now - 86_400_000 * 3,
    },
  ];

  return { groups, notes };
}

export async function ensureSeeded(database = db): Promise<void> {
  await database.transaction(
    'rw',
    [database.importanceLevels, database.groups, database.notes, database.settings],
    async () => {
      const existingImportanceCount = await database.importanceLevels.count();
      if (existingImportanceCount === 0) {
        await database.importanceLevels.bulkPut(DEFAULT_IMPORTANCE_LEVELS);
      }

      const existingSettings = await database.settings.get('app');
      if (!existingSettings) {
        const { groups, notes } = createSeedData();
        const existingNotes = await database.notes.count();
        const existingGroups = await database.groups.count();
        if (existingGroups === 0) {
          await database.groups.bulkPut(groups);
        }
        if (existingNotes === 0) {
          await database.notes.bulkPut(notes);
        }
        await database.settings.put({ ...DEFAULT_SETTINGS, seeded: true });
      }
    },
  );
}
