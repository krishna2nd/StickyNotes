import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, message } from 'antd';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, requestPersistentStorage } from '../db/database';
import { NotesRepo, SettingsRepo } from '../db/repositories';
import { DEFAULT_IMPORTANCE_LEVELS, ensureSeeded } from '../db/seed';
import { useStickyTheme } from '../state/ThemeContext';
import type { Note, SortOption } from '../types/models';
import { isExtensionContext, scheduleNoteReminder } from '../utils/chromeApi';
import { filterNotes, getTabNoteCounts, sortNotes } from '../utils/search';
import { BookmarkTabs } from './BookmarkTabs';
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

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [readerNoteId, setReaderNoteId] = useState<string | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [smartTriageOpen, setSmartTriageOpen] = useState(false);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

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

  const handleTabChange = useCallback(async (nextTab: string) => {
    setActiveTab(nextTab);
    await SettingsRepo.update({ lastActiveTab: nextTab });
  }, []);

  const handleNewNote = useCallback(async () => {
    const fixedTabs = new Set(['all', 'inbox', 'read-later', 'clips', 'archive']);
    const defaultGroupId = fixedTabs.has(activeTab) ? null : activeTab;
    const created = await NotesRepo.create({
      type: 'note',
      contentType: 'markdown',
      title: '',
      body: '',
      importanceId: 'medium',
      groupId: defaultGroupId,
    });
    setEditingNoteId(created.id);
  }, [activeTab]);

  // Global keyboard shortcut: Ctrl/Cmd + N creates a new note
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleNewNote();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewNote]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [notes]);

  const counts = useMemo(
    () => getTabNoteCounts(notes, groups.map((g) => g.id)),
    [notes, groups],
  );

  const visibleNotes = useMemo(() => {
    const filtered = filterNotes(notes, {
      activeTab,
      searchQuery,
      importanceId: importanceFilter,
      tag: tagFilter,
      type: null,
      dateRange,
      readLaterFilter,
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
    settings.sortBy,
    importanceLevels,
  ]);

  const editingNote = useMemo(
    () => notes.find((n) => n.id === editingNoteId) ?? null,
    [notes, editingNoteId],
  );

  const readerNote = useMemo(
    () => notes.find((n) => n.id === readerNoteId) ?? null,
    [notes, readerNoteId],
  );

  const hasActiveFilters = Boolean(
    searchQuery || importanceFilter || tagFilter || dateRange || readLaterFilter !== 'all',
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
          onOpenImportExport={() => setImportExportOpen(true)}
          onOpenSmartTriage={() => setSmartTriageOpen(true)}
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
          <Button
            size="small"
            type="primary"
            onClick={() => void handleNewNote()}
            aria-label="Create new note (Ctrl+N)"
          >
            ➕
          </Button>
          <Button
            size="small"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open Settings"
            title="Settings"
          >
            ⚙️
          </Button>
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
          }}
        />
      )}

      <main className={`flex-1 w-full ${!showFilterBar ? 'pt-4' : ''} ${!showTopBar && !showTabsBar ? 'pt-12' : ''}`}>
        <NoteBoard
          loading={!ready}
          notes={visibleNotes}
          groups={groups}
          importanceLevels={importanceLevels}
          searchQuery={searchQuery}
          isDark={resolved.isDark}
          tintStrength={resolved.noteTintStrength}
          handwriting={settings.handwritingNotes}
          diaryView={settings.diaryView}
          draggable={settings.sortBy === 'manual'}
          selectionMode={selectionMode}
          selectedNoteIds={selectedNoteIds}
          onToggleSelect={(id) =>
            setSelectedNoteIds((prev) =>
              prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
            )
          }
          onReorderNotes={(orderedIds) => void NotesRepo.reorder(orderedIds)}
          onNewNote={() => void handleNewNote()}
          onOpenEditor={(n) => setEditingNoteId(n.id)}
          onOpenReader={(n) => setReaderNoteId(n.id)}
          onTogglePin={(n) => void NotesRepo.update(n.id, { pinned: !n.pinned })}
          onToggleFavourite={(n) => void NotesRepo.update(n.id, { favourite: !n.favourite })}
          onToggleRead={(n) => void NotesRepo.update(n.id, { read: !n.read })}
          onToggleArchive={(n) => void NotesRepo.update(n.id, { archived: !n.archived })}
          onDelete={(id) => {
            void NotesRepo.remove(id);
            void scheduleNoteReminder(id, '', null);
            msgApi.success('Note deleted.');
          }}
          onChangeGroup={(noteId, groupId) => void NotesRepo.update(noteId, { groupId })}
          onSelectTag={(tag) => setTagFilter((prev) => (prev === tag ? null : tag))}
          onToggleChecklist={(n, idx) => void handleToggleChecklist(n, idx)}
        />
      </main>

      <NoteEditorDrawer
        note={editingNote}
        open={Boolean(editingNote)}
        onClose={() => setEditingNoteId(null)}
        groups={groups}
        importanceLevels={importanceLevels}
        allTags={availableTags}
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
        activeTab={activeTab}
        onSelectTab={(tab) => void handleTabChange(tab)}
      />

      <SmartTriageModal
        open={smartTriageOpen}
        onClose={() => setSmartTriageOpen(false)}
        notes={notes}
        groups={groups}
        importanceLevels={importanceLevels}
        selectedNoteIds={selectedNoteIds}
      />
    </div>
  );
};
