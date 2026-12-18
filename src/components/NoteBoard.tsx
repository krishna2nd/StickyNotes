import React, { useMemo } from 'react';
import { Button, Empty, Skeleton } from 'antd';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable';
import { DEFAULT_IMPORTANCE_LEVELS } from '../db/seed';
import type { Group, ImportanceLevel, Note } from '../types/models';
import { groupNotesForDiary } from '../utils/search';
import { NoteCard } from './NoteCard';

interface NoteBoardProps {
  loading: boolean;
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
  onDelete: (id: string) => void;
  onChangeGroup: (noteId: string, groupId: string | null) => void;
  onSelectTag: (tag: string) => void;
  onToggleChecklist: (note: Note, checkboxIndex: number) => void;
}

export const NoteBoard: React.FC<NoteBoardProps> = ({
  loading,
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
  onDelete,
  onChangeGroup,
  onSelectTag,
  onToggleChecklist,
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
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

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = notes.findIndex((n) => n.id === String(active.id));
    const newIdx = notes.findIndex((n) => n.id === String(over.id));
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = [...notes];
    const [moved] = reordered.splice(oldIdx, 1);
    reordered.splice(newIdx, 0, moved);
    onReorderNotes(reordered.map((n) => n.id));
  };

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
          image={<div className="text-5xl mb-2" aria-hidden="true">📝✨</div>}
          description={
            <div className="space-y-1">
              <div className="font-medium">No sticky notes in this view yet</div>
              <div className="text-xs opacity-70">
                Create a sticky note, clip a webpage, or adjust your search filters.
              </div>
            </div>
          }
        >
          <Button type="primary" onClick={onNewNote}>
            ➕ Create First Note
          </Button>
        </Empty>
      </div>
    );
  }

  const renderGrid = (items: Note[]) => (
    <div
      className="w-full grid gap-4"
      style={{
        gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
      }}
    >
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
          draggable={draggable && !diaryView}
          selectionMode={selectionMode}
          selected={selectedSet.has(note.id)}
          onToggleSelect={onToggleSelect}
          onOpenEditor={onOpenEditor}
          onOpenReader={onOpenReader}
          onTogglePin={onTogglePin}
          onToggleFavourite={onToggleFavourite}
          onToggleRead={onToggleRead}
          onToggleArchive={onToggleArchive}
          onDelete={onDelete}
          onChangeGroup={onChangeGroup}
          onSelectTag={onSelectTag}
          onToggleChecklist={onToggleChecklist}
        />
      ))}
    </div>
  );

  if (diaryView) {
    return (
      <div className="w-full px-4 md:px-6 pb-10 space-y-6">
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

  if (draggable) {
    return (
      <div className="w-full px-4 md:px-6 pb-10">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={notes.map((n) => n.id)} strategy={rectSortingStrategy}>
            {renderGrid(notes)}
          </SortableContext>
        </DndContext>
      </div>
    );
  }

  return <div className="w-full px-4 md:px-6 pb-10">{renderGrid(notes)}</div>;
};
