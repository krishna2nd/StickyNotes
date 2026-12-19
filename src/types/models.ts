export type NoteType = 'note' | 'clip' | 'link';

export type BuiltInContentType = 'markdown' | 'html' | 'json' | 'plain' | 'image';
export type ContentTypeId = BuiltInContentType | (string & {});

export interface Note {
  id: string;
  type: NoteType;
  contentType: ContentTypeId;
  title: string;
  body: string;
  importanceId: string;
  groupId: string | null;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  favourite: boolean;
  read: boolean;
  url: string;
  favicon: string;
  excerpt: string;
  readingTimeMin: number;
  articleHtml?: string;
  mediaUrls?: string[];
  reminderAt: number | null;
  deletedAt: number | null;
  customWidth?: number | null;
  customHeight?: number | null;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface Group {
  id: string;
  name: string;
  color: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface ImportanceLevel {
  id: string;
  label: string;
  glyph: string;
  color: string;
  rank: number;
}

export interface Attachment {
  id: string;
  noteId: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: number;
}

export type ThemeMode = 'light' | 'pure-dark' | 'slate-dark' | 'custom';

export interface CustomTheme {
  id: string;
  name: string;
  isDark: boolean;
  bgBase: string;
  bgContainer: string;
  bgElevated: string;
  colorPrimary: string;
  colorText: string;
  borderColor: string;
  noteTintStrength: number;
}

export type SortOption = 'updatedAt' | 'createdAt' | 'importance' | 'manual';

export type AppFontFamily =
  | 'Plus Jakarta Sans'
  | 'DM Sans'
  | 'Outfit'
  | 'Public Sans'
  | 'JetBrains Mono'
  | 'system-ui';

export interface AppSettings {
  id: 'app';
  themeMode: ThemeMode;
  activeCustomThemeId: string | null;
  customThemes: CustomTheme[];
  fontFamily: AppFontFamily;
  fontSize: number;
  handwritingNotes: boolean;
  openOnStartup: boolean;
  useAsNewTab: boolean;
  openAsPinnedTab: boolean;
  defaultTab: string;
  lastActiveTab: string;
  diaryView: boolean;
  sortBy: SortOption;
  showTopBar: boolean;
  showSearchBar: boolean;
  showTabsBar: boolean;
  showFilterBar: boolean;
  googleDriveConnected: boolean;
  googleDriveEmail: string | null;
  googleDriveCustomClientId?: string | null;
  googleDriveAutoDailyBackup: boolean;
  googleDriveBackupFileName: string;
  googleDriveBackupFileId: string | null;
  lastDriveBackupDate: string | null;
  lastDriveBackupAt: number | null;
  tagColors?: Record<string, string>;
  seeded: boolean;
}

export interface ExportedAttachment {
  id: string;
  noteId: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  createdAt: number;
}

export interface StickyDiaryBackup {
  app: 'StickyDiary';
  schemaVersion: 1;
  exportedAt: string;
  settings: Partial<AppSettings>;
  groups: Group[];
  importanceLevels: ImportanceLevel[];
  notes: Note[];
  attachments?: ExportedAttachment[];
}

export type ImportConflictStrategy = 'skip-existing' | 'overwrite-newer' | 'replace-all';

export type FixedTabKey = 'all' | 'inbox' | 'read-later' | 'clips' | 'archive' | 'bin';

export interface TriageDecisionResult {
  noteId: string;
  isActionable: boolean;
  actionableProbability: number;
  suggestedImportanceId: string;
  importanceConfidence: number;
  suggestedGroupId: string | null;
  groupConfidence: number;
  priorityScore: number;
  priorityNormalized: number;
  priorityLabel: string;
  needsReminder: boolean;
  reminderProbability: number;
}
