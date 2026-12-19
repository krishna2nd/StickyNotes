import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Tooltip, message } from 'antd';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, requestPersistentStorage } from '../db/database';
import { NotesRepo, SettingsRepo } from '../db/repositories';
import { DEFAULT_IMPORTANCE_LEVELS, ensureSeeded } from '../db/seed';
import {
  connectGoogleDrive,
  getAccessToken,
  runGoogleDriveBackup,
  shouldRunDailyBackup,
} from '../services/googleDriveBackup';
import { useStickyTheme } from '../state/ThemeContext';
import type { Note, SortOption } from '../types/models';
import { isExtensionContext, scheduleNoteReminder } from '../utils/chromeApi';
import {
  calculateDiaryStreak,
  filterNotes,
  getLocalDateKey,
  getTabNoteCounts,
  sortNotes,
} from '../utils/search';
import { NOTE_TEMPLATES, type NoteTemplate } from '../utils/templates';
import { BookmarkTabs } from './BookmarkTabs';
import { CommandPaletteModal } from './CommandPaletteModal';
import { FilterBar } from './FilterBar';
import { GroupManagerModal } from './GroupManagerModal';
import { ImportExportModal } from './ImportExportModal';
import { NoteBoard } from './NoteBoard';
import { NoteEditorDrawer } from './NoteEditorDrawer';
import { ReaderDrawer } from './ReaderDrawer';
import { SettingsDrawer } from './SettingsDrawer';
import { SmartTriageModal } from './SmartTriageModal';
import { TopBar } from './TopBar';

interface DashboardAppProps {
  onOpenPopupPreview?: () => void;
  isNewTabOverrideMode?: boolean;
}

export const DashboardApp: React.FC<DashboardAppProps> = ({
  onOpenPopupPreview,
  isNewTabOverrideMode = false,
}) => {
  const { settings, resolved } = useStickyTheme();
  const [msgApi, contextHolder] = message.useMessage();
  const [ready, setReady] = useState(false);

  const notes = useLiveQuery(() => db.notes.toArray(), [], []);
  const groups = useLiveQuery(() => db.groups.orderBy('order').toArray(), [], []);
  const importanceLevels = useLiveQuery(
    () => db.importanceLevels.orderBy('rank').toArray(),
    [],
    DEFAULT_IMPORTANCE_LEVELS,
  );

  const [activeTab, setActiveTab] = useState<string>('all');
  const [tabInitialized, setTabInitialized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [importanceFilter, setImportanceFilter] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<[number, number] | null>(null);
  const [readLaterFilter, setReadLaterFilter] = useState<'all' | 'unread' | 'read' | 'favourite'>('all');
  const [quickFilter, setQuickFilter] = useState<'all' | 'pinned' | 'favourite' | 'reminders'>('all');

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [readerNoteId, setReaderNoteId] = useState<string | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [smartTriageOpen, setSmartTriageOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  const [dailyDrivePromptDue, setDailyDrivePromptDue] = useState(false);
  const [dailyDriveSyncing, setDailyDriveSyncing] = useState(false);

  const driveBackupInFlightRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([ensureSeeded(), requestPersistentStorage()]).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || tabInitialized) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('welcome') === '1') {
      setShowWelcomeBanner(true);
    }
    const paramNoteId = params.get('noteId');
    if (paramNoteId) {
      setEditingNoteId(paramNoteId);
    }
    const paramTab = params.get('tab');
    if (paramTab) {
      setActiveTab(paramTab);
    } else if (settings.defaultTab === 'last-used') {
      setActiveTab(settings.lastActiveTab || 'all');
    } else {
      setActiveTab(settings.defaultTab || 'all');
    }
    setTabInitialized(true);
  }, [ready, tabInitialized, settings.defaultTab, settings.lastActiveTab]);

  const checkAndTriggerDailyDriveBackup = useCallback(async () => {
    if (!ready || driveBackupInFlightRef.current) return;
    if (!shouldRunDailyBackup(settings)) {
      setDailyDrivePromptDue(false);
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setDailyDrivePromptDue(true);
      return;
    }

    driveBackupInFlightRef.current = true;
    setDailyDriveSyncing(true);
    try {
      const uploaded = await runGoogleDriveBackup(db, settings, token);
      setDailyDrivePromptDue(false);
      msgApi.success(`☁️ Daily zipped backup synced to Google Drive (${uploaded.name}).`);
    } catch {
      setDailyDrivePromptDue(true);
    } finally {
      driveBackupInFlightRef.current = false;
      setDailyDriveSyncing(false);
    }
  }, [ready, settings, msgApi]);

  useEffect(() => {
    void checkAndTriggerDailyDriveBackup();
    const onActive = () => {
      if (document.visibilityState === 'visible') {
        void checkAndTriggerDailyDriveBackup();
      }
    };
    window.addEventListener('focus', onActive);
    document.addEventListener('visibilitychange', onActive);
    return () => {
      window.removeEventListener('focus', onActive);
      document.removeEventListener('visibilitychange', onActive);
    };
  }, [checkAndTriggerDailyDriveBackup]);

  const handleManualDailySyncBanner = async () => {
    setDailyDriveSyncing(true);
    try {
      let token = getAccessToken();
      if (!token) {
        const res = await connectGoogleDrive(settings.googleDriveCustomClientId);
        token = res.accessToken;
      }
      const uploaded = await runGoogleDriveBackup(db, settings, token);
      setDailyDrivePromptDue(false);
      msgApi.success(`☁️ Daily zipped backup synced (${uploaded.name}).`);
    } catch (err) {
      msgApi.error(
        err instanceof Error ? err.message : 'Google Drive sync cancelled or failed.',
      );
    } finally {
      setDailyDriveSyncing(false);
    }
  };

  const handleTabChange = useCallback(async (nextTab: string) => {
    setActiveTab(nextTab);
    await SettingsRepo.update({ lastActiveTab: nextTab });
  }, []);

  const getCurrentGroupId = useCallback((): string | null => {
    const fixedTabs = new Set(['all', 'inbox', 'read-later', 'clips', 'archive', 'bin']);
    return fixedTabs.has(activeTab) ? null : activeTab;
  }, [activeTab]);

  const handleNewNote = useCallback(async () => {
    const created = await NotesRepo.create({
      type: 'note',
      contentType: 'markdown',
      title: '',
      body: '',
      importanceId: 'medium',
      groupId: getCurrentGroupId(),
    });
    setEditingNoteId(created.id);
  }, [getCurrentGroupId]);

  const handleCreateFromTemplate = useCallback(
    async (template: NoteTemplate) => {
      const built = template.buildNote();
      const created = await NotesRepo.create({
        type: 'note',
        contentType: template.contentType,
        title: built.title,
        body: built.body,
        importanceId: template.importanceId,
        groupId: getCurrentGroupId(),
        tags: [...template.tags],
      });
      setEditingNoteId(created.id);
    },
    [getCurrentGroupId],
  );

  const handleOpenTodayDiary = useCallback(async () => {
    const todayKey = getLocalDateKey(Date.now());
    const expectedTitle = `Diary — ${todayKey}`;
    const existing = notes.find(
      (n) =>
        n.deletedAt == null &&
        !n.archived &&
        (n.title === expectedTitle ||
          (n.tags.includes('daily-diary') && getLocalDateKey(n.createdAt) === todayKey)),
    );
    if (existing) {
      setEditingNoteId(existing.id);
      return;
    }
    const diaryTemplate = NOTE_TEMPLATES.find((t) => t.id === 'daily-diary') ?? NOTE_TEMPLATES[0];
    await handleCreateFromTemplate(diaryTemplate);
  }, [notes, handleCreateFromTemplate]);

  const handleToggleFocusMode = useCallback(async () => {
    const currentlyHidden =
      !(settings.showTopBar ?? true) &&
      !(settings.showTabsBar ?? true) &&
      !(settings.showFilterBar ?? true);
    const nextVisible = currentlyHidden;
    await SettingsRepo.update({
      showTopBar: nextVisible,
      showTabsBar: nextVisible,
      showFilterBar: nextVisible,
    });
    msgApi.info(nextVisible ? 'Restored workspace bars.' : 'Focus mode enabled.');
  }, [settings.showTopBar, settings.showTabsBar, settings.showFilterBar, msgApi]);

  // Global keyboard shortcuts: Ctrl/Cmd + N (new note), Ctrl/Cmd + K (command palette)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleNewNote();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewNote]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      if (n.deletedAt != null) continue;
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [notes]);

  const counts = useMemo(
    () => getTabNoteCounts(notes, groups.map((g) => g.id)),
    [notes, groups],
  );

  const diaryStreak = useMemo(() => calculateDiaryStreak(notes), [notes]);

  const visibleNotes = useMemo(() => {
    const filtered = filterNotes(notes, {
      activeTab,
      searchQuery,
      importanceId: importanceFilter,
      tag: tagFilter,
      type: null,
      dateRange,
      readLaterFilter,
      quickFilter,
    });
    return sortNotes(filtered, settings.sortBy, importanceLevels);
  }, [
    notes,
    activeTab,
    searchQuery,
    importanceFilter,
    tagFilter,
    dateRange,
    readLaterFilter,
    quickFilter,
    settings.sortBy,
    importanceLevels,
  ]);

  const handleReorderNotes = useCallback(
    async (reorderedVisibleIds: string[]) => {
      const visibleSet = new Set(reorderedVisibleIds);
      const remaining = sortNotes(
        notes.filter((n) => !visibleSet.has(n.id)),
        settings.sortBy,
        importanceLevels,
      );
      await NotesRepo.reorder([...reorderedVisibleIds, ...remaining.map((n) => n.id)]);
      if (settings.sortBy !== 'manual') {
        await SettingsRepo.update({ sortBy: 'manual' });
        msgApi.info('Saved custom drag-and-drop note order.');
      }
    },
    [notes, settings.sortBy, importanceLevels, msgApi],
  );

  const handleMoveToBin = useCallback(
    async (id: string) => {
      await NotesRepo.moveToBin(id);
      await scheduleNoteReminder(id, '', null);
      msgApi.info({
        content: (
          <span className="inline-flex items-center gap-2">
            <span>Moved note to Recycle Bin.</span>
            <Button
              size="small"
              type="link"
              onClick={() => {
                void NotesRepo.restoreFromBin(id);
              }}
            >
              Undo
            </Button>
          </span>
        ),
        duration: 4,
      });
    },
    [msgApi],
  );

  const handleRestoreFromBin = useCallback(
    async (id: string) => {
      await NotesRepo.restoreFromBin(id);
      msgApi.success('Note restored from Recycle Bin.');
    },
    [msgApi],
  );

  const handlePermanentDelete = useCallback(
    async (id: string) => {
      await NotesRepo.remove(id);
      msgApi.success('Note permanently deleted.');
    },
    [msgApi],
  );

  const handleRestoreAllBin = useCallback(async () => {
    const count = await NotesRepo.restoreAllFromBin();
    msgApi.success(`Restored ${count} note${count === 1 ? '' : 's'} from Recycle Bin.`);
  }, [msgApi]);

  const handleEmptyBin = useCallback(async () => {
    const count = await NotesRepo.emptyBin();
    msgApi.success(`Permanently deleted ${count} note${count === 1 ? '' : 's'} from Recycle Bin.`);
  }, [msgApi]);

  const handleDuplicateNote = useCallback(
    async (note: Note) => {
      const copy = await NotesRepo.create({
        type: note.type,
        contentType: note.contentType,
        title: note.title ? `${note.title} (Copy)` : 'Untitled Copy',
        body: note.body,
        importanceId: note.importanceId,
        groupId: note.groupId,
        tags: [...note.tags],
        url: note.url,
        favicon: note.favicon,
      });
      msgApi.success(`Duplicated "${copy.title}".`);
    },
    [msgApi],
  );

  const editingNote = useMemo(
    () => notes.find((n) => n.id === editingNoteId) ?? null,
    [notes, editingNoteId],
  );

  const readerNote = useMemo(
    () => notes.find((n) => n.id === readerNoteId) ?? null,
    [notes, readerNoteId],
  );

  const hasActiveFilters = Boolean(
    searchQuery ||
      importanceFilter ||
      tagFilter ||
      dateRange ||
      readLaterFilter !== 'all' ||
      quickFilter !== 'all',
  );

  const handleToggleChecklist = async (note: Note, checkboxIndex: number) => {
    let current = -1;
    const nextBody = note.body.replace(/- \[([ xX])\]/g, (match, state: string) => {
      current += 1;
      if (current === checkboxIndex) {
        return state.toLowerCase() === 'x' ? '- [ ]' : '- [x]';
      }
      return match;
    });
    await NotesRepo.update(note.id, { body: nextBody });
  };

  // Honour New Tab override toggle when opened as Brave New Tab page
  if (
    isNewTabOverrideMode &&
    ready &&
    !settings.useAsNewTab &&
    !new URLSearchParams(window.location.search).has('explicit')
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div
          className="max-w-md w-full p-6 rounded-xl border text-center space-y-4"
          style={{
            backgroundColor: resolved.bgContainer,
            borderColor: resolved.borderColor,
          }}
        >
          <div className="text-3xl" aria-hidden="true">🏠</div>
          <h1 className="text-lg font-bold m-0">StickyDiary New Tab is turned off</h1>
          <p className="text-sm opacity-75 m-0">
            Because Chromium extensions declare New Tab overrides statically, you can jump to your
            standard start page or re-enable StickyDiary below.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {isExtensionContext() && (
              <Button href="chrome://new-tab-page" type="default">
                Open the Brave start page
              </Button>
            )}
            <Button
              type="primary"
              onClick={async () => {
                await SettingsRepo.update({ useAsNewTab: true });
                msgApi.success('StickyDiary New Tab enabled.');
              }}
            >
              Use StickyDiary on New Tab
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const showTopBar = settings.showTopBar ?? true;
  const showSearchBar = settings.showSearchBar ?? true;
  const showTabsBar = settings.showTabsBar ?? true;
  const showFilterBar = settings.showFilterBar ?? true;
  const barsHidden = !showTopBar && !showTabsBar && !showFilterBar;

  return (
    <div
      className="min-h-screen w-full flex flex-col"
      style={{
        backgroundColor: resolved.bgBase,
        color: resolved.colorText,
      }}
    >
      {contextHolder}
      {showTopBar ? (
        <TopBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          showSearchBar={showSearchBar}
          onNewNote={() => void handleNewNote()}
          onCreateFromTemplate={(tpl) => void handleCreateFromTemplate(tpl)}
          onOpenTodayDiary={() => void handleOpenTodayDiary()}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenImportExport={() => setImportExportOpen(true)}
          onOpenSmartTriage={() => setSmartTriageOpen(true)}
          onToggleFocusMode={() => void handleToggleFocusMode()}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenPopupPreview={onOpenPopupPreview}
          themeMode={settings.themeMode}
          onToggleDarkMode={() =>
            void SettingsRepo.update({
              themeMode: resolved.isDark ? 'light' : 'pure-dark',
            })
          }
          isDark={resolved.isDark}
          bgContainer={resolved.bgContainer}
          borderColor={resolved.borderColor}
        />
      ) : (
        <div className="fixed top-3 right-4 z-40 flex items-center gap-1.5">
          <Tooltip title="New Note (Ctrl+N)">
            <Button
              size="small"
              type="primary"
              onClick={() => void handleNewNote()}
              aria-label="Create new note (Ctrl+N)"
            >
              ➕
            </Button>
          </Tooltip>
          <Tooltip title="Command Palette (Ctrl/Cmd+K)">
            <Button
              size="small"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open command palette (Ctrl+K)"
            >
              ⚡
            </Button>
          </Tooltip>
          <Tooltip title="Show Workspace Bars">
            <Button
              size="small"
              onClick={() => void handleToggleFocusMode()}
              aria-label="Show workspace bars"
            >
              👁️
            </Button>
          </Tooltip>
          <Tooltip title="Settings">
            <Button
              size="small"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings"
            >
              ⚙️
            </Button>
          </Tooltip>
        </div>
      )}

      {showTabsBar && (
        <BookmarkTabs
          activeTab={activeTab}
          onChangeTab={(k) => void handleTabChange(k)}
          groups={groups}
          counts={counts}
          onOpenGroupManager={() => setGroupModalOpen(true)}
          bgContainer={resolved.bgContainer}
          borderColor={resolved.borderColor}
        />
      )}

      {dailyDrivePromptDue && (
        <div className="px-4 md:px-6 pt-3">
          <Alert
            type="info"
            showIcon
            title={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm">
                  ☁️ Daily Google Drive backup is ready for today — updates{' '}
                  <code>{settings.googleDriveBackupFileName}</code> (no duplicates).
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="small"
                    type="primary"
                    loading={dailyDriveSyncing}
                    onClick={() => void handleManualDailySyncBanner()}
                  >
                    ☁️ Sync Today&apos;s Zip
                  </Button>
                  <Button size="small" onClick={() => setDailyDrivePromptDue(false)}>
                    Later
                  </Button>
                </div>
              </div>
            }
          />
        </div>
      )}

      {showWelcomeBanner && (
        <div className="px-4 md:px-6 pt-3">
          <Alert
            type="success"
            showIcon
            closable
            onClose={() => setShowWelcomeBanner(false)}
            title="Welcome to StickyDiary!"
            description="All your sticky notes, coloured bookmark tabs, web clips, and Read Later links are saved privately in your browser's IndexedDB."
          />
        </div>
      )}

      {showFilterBar && (
        <FilterBar
          activeTab={activeTab}
          importanceLevels={importanceLevels}
          importanceFilter={importanceFilter}
          onImportanceFilterChange={setImportanceFilter}
          availableTags={availableTags}
          tagColors={settings.tagColors}
          tagFilter={tagFilter}
          onTagFilterChange={setTagFilter}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          sortBy={settings.sortBy}
          onSortByChange={(sort: SortOption) => void SettingsRepo.update({ sortBy: sort })}
          diaryView={settings.diaryView}
          onDiaryViewChange={(checked) => void SettingsRepo.update({ diaryView: checked })}
          handwritingNotes={settings.handwritingNotes}
          onHandwritingChange={(checked) => void SettingsRepo.update({ handwritingNotes: checked })}
          readLaterFilter={readLaterFilter}
          onReadLaterFilterChange={setReadLaterFilter}
          quickFilter={quickFilter}
          onQuickFilterChange={setQuickFilter}
          diaryStreak={diaryStreak}
          selectedNoteIds={selectedNoteIds}
          selectionMode={selectionMode}
          onToggleSelectionMode={() => setSelectionMode((prev) => !prev)}
          onClearSelection={() => setSelectedNoteIds([])}
          onExportSelected={() => setImportExportOpen(true)}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={() => {
            setSearchQuery('');
            setImportanceFilter(null);
            setTagFilter(null);
            setDateRange(null);
            setReadLaterFilter('all');
            setQuickFilter('all');
          }}
        />
      )}

      <main className={`flex-1 w-full ${!showFilterBar ? 'pt-4' : ''} ${!showTopBar && !showTabsBar ? 'pt-12' : ''}`}>
        <NoteBoard
          loading={!ready}
          activeTab={activeTab}
          notes={visibleNotes}
          groups={groups}
          importanceLevels={importanceLevels}
          searchQuery={searchQuery}
          isDark={resolved.isDark}
          tintStrength={resolved.noteTintStrength}
          handwriting={settings.handwritingNotes}
          diaryView={settings.diaryView}
          draggable={activeTab !== 'bin' && !settings.diaryView}
          selectionMode={selectionMode}
          selectedNoteIds={selectedNoteIds}
          onToggleSelect={(id) =>
            setSelectedNoteIds((prev) =>
              prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
            )
          }
          onReorderNotes={(orderedIds) => void handleReorderNotes(orderedIds)}
          onNewNote={() => void handleNewNote()}
          onOpenEditor={(n) => setEditingNoteId(n.id)}
          onOpenReader={(n) => setReaderNoteId(n.id)}
          onTogglePin={(n) => void NotesRepo.update(n.id, { pinned: !n.pinned })}
          onToggleFavourite={(n) => void NotesRepo.update(n.id, { favourite: !n.favourite })}
          onToggleRead={(n) => void NotesRepo.update(n.id, { read: !n.read })}
          onToggleArchive={(n) => void NotesRepo.update(n.id, { archived: !n.archived })}
          onDuplicate={(n) => void handleDuplicateNote(n)}
          onMoveToBin={(id) => void handleMoveToBin(id)}
          onRestoreFromBin={(id) => void handleRestoreFromBin(id)}
          onPermanentDelete={(id) => void handlePermanentDelete(id)}
          onRestoreAllBin={() => void handleRestoreAllBin()}
          onEmptyBin={() => void handleEmptyBin()}
          onChangeGroup={(noteId, groupId) => void NotesRepo.update(noteId, { groupId })}
          onSelectTag={(tag) => setTagFilter((prev) => (prev === tag ? null : tag))}
          onToggleChecklist={(n, idx) => void handleToggleChecklist(n, idx)}
          tagColors={settings.tagColors}
          onResizeNote={(id, customWidth, customHeight) =>
            void NotesRepo.update(id, { customWidth, customHeight })
          }
        />
      </main>

      <NoteEditorDrawer
        note={editingNote}
        open={Boolean(editingNote)}
        onClose={() => setEditingNoteId(null)}
        groups={groups}
        importanceLevels={importanceLevels}
        allTags={availableTags}
        tagColors={settings.tagColors}
        isDark={resolved.isDark}
      />

      <ReaderDrawer
        note={readerNote}
        open={Boolean(readerNote)}
        onClose={() => setReaderNoteId(null)}
        onToggleRead={(n) => void NotesRepo.update(n.id, { read: !n.read })}
        onToggleFavourite={(n) => void NotesRepo.update(n.id, { favourite: !n.favourite })}
        onToggleArchive={(n) => {
          void NotesRepo.update(n.id, { archived: !n.archived });
          setReaderNoteId(null);
        }}
      />

      <GroupManagerModal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        groups={groups}
        counts={counts}
        isDark={resolved.isDark}
      />

      <ImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        groups={groups}
        selectedNoteIds={selectedNoteIds}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        groups={groups}
        importanceLevels={importanceLevels}
        allTags={availableTags}
        activeTab={activeTab}
        onSelectTab={(tab) => void handleTabChange(tab)}
      />

      <SmartTriageModal
        open={smartTriageOpen}
        onClose={() => setSmartTriageOpen(false)}
        notes={notes.filter((n) => n.deletedAt == null)}
        groups={groups}
        importanceLevels={importanceLevels}
        selectedNoteIds={selectedNoteIds}
      />

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        notes={notes}
        groups={groups}
        isDark={resolved.isDark}
        barsHidden={barsHidden}
        onOpenTodayDiary={() => void handleOpenTodayDiary()}
        onCreateFromTemplate={(tpl) => void handleCreateFromTemplate(tpl)}
        onOpenNote={(n) => setEditingNoteId(n.id)}
        onSelectTab={(tabKey) => void handleTabChange(tabKey)}
        onToggleFocusMode={() => void handleToggleFocusMode()}
        onToggleDarkMode={() =>
          void SettingsRepo.update({
            themeMode: resolved.isDark ? 'light' : 'pure-dark',
          })
        }
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenBackup={() => setImportExportOpen(true)}
      />
    </div>
  );
};

