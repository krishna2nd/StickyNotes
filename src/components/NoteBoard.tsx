import React, { useMemo, useState } from 'react';
import { Alert, Button, Empty, Popconfirm, Skeleton } from 'antd';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { DEFAULT_IMPORTANCE_LEVELS } from '../db/seed';
import type { Group, ImportanceLevel, Note } from '../types/models';
import { groupNotesForDiary } from '../utils/search';
import { NoteCard } from './NoteCard';

interface NoteBoardProps {
  loading: boolean;
  activeTab: string;
  notes: Note[];
  groups: Group[];
  importanceLevels: ImportanceLevel[];
  searchQuery: string;
  isDark: boolean;
  tintStrength: number;
  handwriting: boolean;
  diaryView: boolean;
  draggable: boolean;
  selectionMode: boolean;
  selectedNoteIds: string[];
  onToggleSelect: (id: string) => void;
  onReorderNotes: (orderedIds: string[]) => void;
  onNewNote: () => void;
  onOpenEditor: (note: Note) => void;
  onOpenReader: (note: Note) => void;
  onTogglePin: (note: Note) => void;
  onToggleFavourite: (note: Note) => void;
  onToggleRead: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
  onDuplicate: (note: Note) => void;
  onMoveToBin: (id: string) => void;
  onRestoreFromBin: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onRestoreAllBin: () => void;
  onEmptyBin: () => void;
  onChangeGroup: (noteId: string, groupId: string | null) => void;
  onSelectTag: (tag: string) => void;
  onToggleChecklist: (note: Note, checkboxIndex: number) => void;
  tagColors?: Record<string, string>;
  onResizeNote?: (id: string, customWidth: number | null, customHeight: number | null) => void;
}

export const NoteBoard: React.FC<NoteBoardProps> = ({
  loading,
  activeTab,
  notes,
  groups,
  importanceLevels,
  searchQuery,
  isDark,
  tintStrength,
  handwriting,
  diaryView,
  draggable,
  selectionMode,
  selectedNoteIds,
  onToggleSelect,
  onReorderNotes,
  onNewNote,
  onOpenEditor,
  onOpenReader,
  onTogglePin,
  onToggleFavourite,
  onToggleRead,
  onToggleArchive,
  onDuplicate,
  onMoveToBin,
  onRestoreFromBin,
  onPermanentDelete,
  onRestoreAllBin,
  onEmptyBin,
  onChangeGroup,
  onSelectTag,
  onToggleChecklist,
  tagColors,
  onResizeNote,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const groupMap = useMemo(() => {
    const map = new Map<string, Group>();
    for (const g of groups) map.set(g.id, g);
    return map;
  }, [groups]);

  const importanceMap = useMemo(() => {
    const map = new Map<string, ImportanceLevel>();
    for (const lvl of importanceLevels) map.set(lvl.id, lvl);
    return map;
  }, [importanceLevels]);

  const fallbackImportance = DEFAULT_IMPORTANCE_LEVELS[DEFAULT_IMPORTANCE_LEVELS.length - 1];
  const selectedSet = useMemo(() => new Set(selectedNoteIds), [selectedNoteIds]);
  const diaryBuckets = useMemo(() => groupNotesForDiary(notes), [notes]);
  const draggingNote = useMemo(
    () => (draggingId ? notes.find((n) => n.id === draggingId) ?? null : null),
    [draggingId, notes],
  );

  const handleDragStart = (event: DragStartEvent) => {
    setDraggingId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = notes.findIndex((n) => n.id === String(active.id));
    const newIdx = notes.findIndex((n) => n.id === String(over.id));
    if (oldIdx === -1 || newIdx === -1) return;

    const moved = notes[oldIdx];
    const target = notes[newIdx];
    const reordered = [...notes];

    // Keep pinned notes grouped together at the top while reordering within pinned/unpinned section
    if (moved.pinned !== target.pinned) {
      const samePinIndices = notes
        .map((n, idx) => (n.pinned === moved.pinned ? idx : -1))
        .filter((idx) => idx !== -1);
      if (samePinIndices.length === 0) return;
      const clampedIdx = moved.pinned
        ? samePinIndices[samePinIndices.length - 1]
        : samePinIndices[0];
      reordered.splice(oldIdx, 1);
      reordered.splice(clampedIdx, 0, moved);
    } else {
      reordered.splice(oldIdx, 1);
      reordered.splice(newIdx, 0, moved);
    }

    onReorderNotes(reordered.map((n) => n.id));
  };

  const isBinTab = activeTab === 'bin';

  if (loading) {
    return (
      <div className="w-full px-4 md:px-6 pb-8 grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="rounded-lg border p-4 h-[240px]"
            style={{ borderColor: isDark ? '#222530' : '#e2e5ea' }}
          >
            <Skeleton active paragraph={{ rows: 5 }} />
          </div>
        ))}
      </div>
    );
  }

  if (notes.length === 0) {
    return (
      <div className="w-full px-4 md:px-6 py-16 flex flex-col items-center justify-center">
        <Empty
          image={<div className="text-5xl mb-2" aria-hidden="true">{isBinTab ? '🗑️' : '📝✨'}</div>}
          description={
            isBinTab ? (
              <div className="space-y-1">
                <div className="font-medium">Recycle Bin is empty</div>
                <div className="text-xs opacity-70">
                  Deleted notes are stored here safely until you restore them or empty the bin manually.
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="font-medium">No sticky notes in this view yet</div>
                <div className="text-xs opacity-70">
                  Create a sticky note, clip a webpage, or adjust your search filters.
                </div>
              </div>
            )
          }
        >
          {!isBinTab && (
            <Button type="primary" onClick={onNewNote}>
              ➕ Create First Note
            </Button>
          )}
        </Empty>
      </div>
    );
  }

  const renderBinBanner = () =>
    isBinTab ? (
      <div className="mb-4">
        <Alert
          type="warning"
          showIcon
          title={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">
                🗑️ Recycle Bin ({notes.length}) — Notes stay here until restored or manually cleared.
              </span>
              <div className="flex items-center gap-2">
                <Button size="small" onClick={onRestoreAllBin}>
                  ♻️ Restore All
                </Button>
                <Popconfirm
                  title={`Empty Recycle Bin (${notes.length} note${notes.length === 1 ? '' : 's'})?`}
                  description="This permanently deletes all binned notes and their attachments."
                  okText="Empty Bin"
                  okButtonProps={{ danger: true }}
                  onConfirm={onEmptyBin}
                >
                  <Button size="small" danger>
                    🧹 Empty Bin
                  </Button>
                </Popconfirm>
              </div>
            </div>
          }
        />
      </div>
    ) : null;

  const renderGrid = (items: Note[]) => (
    <div className="w-full flex flex-wrap items-start gap-4">
      {items.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          group={note.groupId ? groupMap.get(note.groupId) : undefined}
          allGroups={groups}
          importance={importanceMap.get(note.importanceId) ?? fallbackImportance}
          searchQuery={searchQuery}
          isDark={isDark}
          tintStrength={tintStrength}
          handwriting={handwriting}
          draggable={draggable && !diaryView && !isBinTab}
          selectionMode={selectionMode}
          selected={selectedSet.has(note.id)}
          onToggleSelect={onToggleSelect}
          onOpenEditor={onOpenEditor}
          onOpenReader={onOpenReader}
          onTogglePin={onTogglePin}
          onToggleFavourite={onToggleFavourite}
          onToggleRead={onToggleRead}
          onToggleArchive={onToggleArchive}
          onDuplicate={onDuplicate}
          onMoveToBin={onMoveToBin}
          onRestoreFromBin={onRestoreFromBin}
          onPermanentDelete={onPermanentDelete}
          onChangeGroup={onChangeGroup}
          onSelectTag={onSelectTag}
          onToggleChecklist={onToggleChecklist}
          tagColors={tagColors}
          onResizeNote={onResizeNote}
        />
      ))}
    </div>
  );

  if (diaryView) {
    return (
      <div className="w-full px-4 md:px-6 pb-10 space-y-6">
        {renderBinBanner()}
        {diaryBuckets.map((bucket) => (
          <section key={bucket.key} className="space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2 opacity-85 m-0">
              <span aria-hidden="true">📅</span>
              <span>{bucket.label}</span>
              <span className="text-xs opacity-60 tabular-nums">({bucket.notes.length})</span>
            </h2>
            {renderGrid(bucket.notes)}
          </section>
        ))}
      </div>
    );
  }

  if (draggable && !isBinTab) {
    return (
      <div className="w-full px-4 md:px-6 pb-10">
        {renderBinBanner()}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDraggingId(null)}
        >
          <SortableContext items={notes.map((n) => n.id)} strategy={rectSortingStrategy}>
            {renderGrid(notes)}
          </SortableContext>
          <DragOverlay>
            {draggingNote ? (
              <NoteCard
                note={draggingNote}
                group={draggingNote.groupId ? groupMap.get(draggingNote.groupId) : undefined}
                allGroups={groups}
                importance={importanceMap.get(draggingNote.importanceId) ?? fallbackImportance}
                searchQuery={searchQuery}
                isDark={isDark}
                tintStrength={tintStrength}
                handwriting={handwriting}
                draggable={false}
                isOverlay
                selectionMode={false}
                selected={false}
                onToggleSelect={() => undefined}
                onOpenEditor={() => undefined}
                onOpenReader={() => undefined}
                onTogglePin={() => undefined}
                onToggleFavourite={() => undefined}
                onToggleRead={() => undefined}
                onToggleArchive={() => undefined}
                onDuplicate={() => undefined}
                onMoveToBin={() => undefined}
                onRestoreFromBin={() => undefined}
                onPermanentDelete={() => undefined}
                onChangeGroup={() => undefined}
                onSelectTag={() => undefined}
                onToggleChecklist={() => undefined}
                tagColors={tagColors}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    );
  }

  return (
    <div className="w-full px-4 md:px-6 pb-10">
      {renderBinBanner()}
      {renderGrid(notes)}
    </div>
  );
};

