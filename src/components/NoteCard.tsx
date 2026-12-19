import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Checkbox, Dropdown, Popconfirm, Tooltip } from 'antd';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AttachmentsRepo } from '../db/repositories';
import { getContentPlugin } from '../plugins/contentTypes';
import type { Group, ImportanceLevel, Note } from '../types/models';
import { getNoteCardPalette, getTagBadgeStyle } from '../utils/color';
import { extractDomain } from '../utils/reading';
import { getChecklistProgress, getHighlightSegments } from '../utils/search';

interface NoteCardProps {
  note: Note;
  group: Group | undefined;
  allGroups: Group[];
  importance: ImportanceLevel;
  searchQuery: string;
  isDark: boolean;
  tintStrength: number;
  handwriting: boolean;
  draggable: boolean;
  isOverlay?: boolean;
  selectionMode: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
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
  onChangeGroup: (noteId: string, groupId: string | null) => void;
  onSelectTag: (tag: string) => void;
  onToggleChecklist: (note: Note, checkboxIndex: number) => void;
  tagColors?: Record<string, string>;
  onResizeNote?: (id: string, customWidth: number | null, customHeight: number | null) => void;
}

const HighlightText: React.FC<{ text: string; query: string }> = ({ text, query }) => {
  const segments = useMemo(() => getHighlightSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, i) =>
        seg.match ? (
          <mark
            key={i}
            className="px-0.5 rounded bg-amber-300/70 text-slate-950"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
};

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  group,
  allGroups,
  importance,
  searchQuery,
  isDark,
  tintStrength,
  handwriting,
  draggable,
  isOverlay = false,
  selectionMode,
  selected,
  onToggleSelect,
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
  onChangeGroup,
  onSelectTag,
  onToggleChecklist,
  tagColors,
  onResizeNote,
}) => {
  const [resolvedAttachments, setResolvedAttachments] = useState<Record<string, string>>({});
  const [resizingSize, setResizingSize] = useState<{ width: number; height: number } | null>(null);
  const articleElRef = useRef<HTMLElement | null>(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: note.id, disabled: !draggable || isOverlay || resizingSize !== null });

  const setCombinedRef = (el: HTMLElement | null) => {
    articleElRef.current = el;
    if (!isOverlay) {
      setNodeRef(el);
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onResizeNote || !articleElRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = articleElRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = rect.width;
    const startH = rect.height;
    let latestW = Math.round(startW);
    let latestH = Math.round(startH);

    setResizingSize({ width: latestW, height: latestH });

    const onMove = (ev: PointerEvent) => {
      latestW = Math.max(240, Math.min(960, Math.round(startW + (ev.clientX - startX))));
      latestH = Math.max(200, Math.min(760, Math.round(startH + (ev.clientY - startY))));
      setResizingSize({ width: latestW, height: latestH });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setResizingSize(null);
      onResizeNote(note.id, latestW, latestH);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    if (note.body.includes('attachment://')) {
      AttachmentsRepo.getForNote(note.id).then((items) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const item of items) {
          const objUrl = URL.createObjectURL(item.blob);
          objectUrls.push(objUrl);
          map[item.id] = objUrl;
        }
        setResolvedAttachments(map);
      });
    }
    return () => {
      active = false;
      for (const u of objectUrls) {
        URL.revokeObjectURL(u);
      }
    };
  }, [note.id, note.body]);

  const palette = useMemo(
    () => getNoteCardPalette(importance.color, isDark, tintStrength),
    [importance.color, isDark, tintStrength],
  );

  const plugin = useMemo(() => getContentPlugin(note.contentType), [note.contentType]);
  const DisplayComponent = plugin.DisplayComponent;
  const checklistProgress = useMemo(() => getChecklistProgress(note.body), [note.body]);
  const isBinned = note.deletedAt != null;

  const groupMenuItems = useMemo(
    () => [
      {
        key: 'inbox',
        label: '📥 Inbox (No group)',
        onClick: () => onChangeGroup(note.id, null),
      },
      ...allGroups.map((g) => ({
        key: g.id,
        label: (
          <span className="inline-flex items-center gap-2">
            <span
              style={{
                display: 'inline-block',
                width: 10,
                height: 12,
                backgroundColor: g.color,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)',
              }}
            />
            <span>{g.name}</span>
          </span>
        ),
        onClick: () => onChangeGroup(note.id, g.id),
      })),
    ],
    [allGroups, note.id, onChangeGroup],
  );

  const bookmarkColor = group?.color ?? (isDark ? '#64748b' : '#94a3b8');

  const activeWidth = resizingSize?.width ?? note.customWidth ?? null;
  const activeHeight = resizingSize?.height ?? note.customHeight ?? null;

  return (
    <article
      ref={setCombinedRef}
      style={{
        transform: isOverlay ? undefined : CSS.Transform.toString(transform),
        transition: isOverlay || resizingSize ? 'none' : transition,
        opacity: isDragging && !isOverlay ? 0.35 : isBinned ? 0.88 : 1,
        backgroundColor: palette.background,
        borderColor: selected ? '#1677ff' : palette.border,
        color: palette.text,
        width: activeWidth ? `${activeWidth}px` : undefined,
        height: activeHeight ? `${activeHeight}px` : undefined,
        flex: activeWidth ? '0 0 auto' : '1 1 290px',
        minWidth: activeWidth ? undefined : 270,
        maxWidth: activeWidth ? '100%' : 'min(100%, 420px)',
        '--note-fold-color': palette.foldCorner,
        '--note-scrollbar-thumb': palette.scrollbarThumb,
      } as React.CSSProperties}
      className={`sticky-note-card rounded-lg border flex flex-col justify-between p-4 ${
        activeHeight ? '' : 'min-h-[240px] max-h-[380px]'
      } ${handwriting ? 'sticky-note-handwriting' : ''} ${
        selected ? 'ring-2 ring-blue-500' : ''
      } ${isOverlay ? 'shadow-2xl scale-[1.02]' : ''}`}
      data-testid={`note-card-${note.id}`}
    >
      <div className="sticky-note-fold" aria-hidden="true" />

      {/* Top Bookmark Ribbon & Header */}
      <div>
        <div className="flex items-start justify-between gap-2 pr-5 mb-2">
          <div className="flex items-start gap-1.5 min-w-0 flex-1">
            {selectionMode && (
              <Checkbox
                checked={selected}
                onChange={() => onToggleSelect(note.id)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Select note ${note.title || 'Untitled'}`}
              />
            )}
            {draggable && (
              <Tooltip title="Drag to reorder note">
                <button
                  type="button"
                  {...attributes}
                  {...listeners}
                  className="cursor-grab active:cursor-grabbing bg-transparent border-0 px-1 py-0.5 text-sm leading-none opacity-60 hover:opacity-100 mt-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  aria-label={`Drag to reorder ${note.title || 'Untitled'}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  ⋮⋮
                </button>
              </Tooltip>
            )}
            <button
              type="button"
              onClick={() => onOpenEditor(note)}
              className="text-left bg-transparent border-0 p-0 text-inherit cursor-pointer font-semibold text-base leading-snug break-words flex-1 hover:underline"
            >
              {note.pinned && !isBinned && <span className="mr-1" aria-label="Pinned">📌</span>}
              <HighlightText text={note.title || 'Untitled Note'} query={searchQuery} />
            </button>
          </div>

          <Dropdown menu={{ items: groupMenuItems }} trigger={['click']} disabled={isBinned}>
            <Tooltip title={group ? `Group: ${group.name} (click to change)` : 'Inbox (click to assign group)'}>
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                aria-label={`Change group for ${note.title || 'Untitled'}`}
                className="bg-transparent border-0 p-1 cursor-pointer hover:scale-110 transition-transform shrink-0"
                title={group ? group.name : 'Inbox'}
              >
                <span
                  aria-hidden="true"
                  style={{
                    display: 'inline-block',
                    width: 14,
                    height: 18,
                    backgroundColor: bookmarkColor,
                    clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                  }}
                />
              </button>
            </Tooltip>
          </Dropdown>
        </div>

        {/* Source URL bar for Web Clips and Read Later Links */}
        {note.url && (
          <div
            className="flex items-center gap-1.5 text-xs mb-2 truncate"
            style={{ color: palette.mutedText }}
          >
            {note.favicon ? (
              <img
                src={note.favicon}
                alt=""
                width={14}
                height={14}
                referrerPolicy="no-referrer"
                className="rounded-sm shrink-0"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <span aria-hidden="true">🌐</span>
            )}
            <a
              href={note.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="truncate underline-offset-2 hover:underline text-inherit"
            >
              <HighlightText text={extractDomain(note.url)} query={searchQuery} />
            </a>
            {note.readingTimeMin > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 tabular-nums">{note.readingTimeMin} min read</span>
              </>
            )}
            {note.type === 'link' && note.read && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">✅ Read</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Note Content Body (Theme-colored scrollbar) */}
      <div
        className="mac-scroll flex-1 min-h-0 pr-1.5 my-1 cursor-pointer"
        style={activeHeight ? undefined : { maxHeight: 205 }}
        onClick={() => onOpenEditor(note)}
      >
        <DisplayComponent
          value={note.body}
          compact
          isDark={isDark}
          resolvedAttachments={resolvedAttachments}
          onToggleChecklist={(idx) => onToggleChecklist(note, idx)}
        />
      </div>

      {/* Metadata & Action Bar */}
      <div className="pt-2 mt-1 border-t border-black/10 dark:border-white/10">
        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs mb-1.5"
          style={{ color: palette.mutedText }}
        >
          <span className="inline-flex items-center gap-1 font-medium">
            <span aria-hidden="true">{importance.glyph}</span>
            <span>{importance.label}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {isBinned && note.deletedAt
              ? `Binned ${new Date(note.deletedAt).toLocaleDateString()}`
              : new Date(note.updatedAt).toLocaleDateString()}
          </span>
          {checklistProgress.total > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium">
                {checklistProgress.done === checklistProgress.total ? '🎉' : '✅'}{' '}
                {checklistProgress.done}/{checklistProgress.total}
              </span>
            </>
          )}
          {note.contentType !== 'markdown' && (
            <>
              <span aria-hidden="true">·</span>
              <span>{plugin.label}</span>
            </>
          )}
          {note.tags.map((tag) => {
            const badgeStyle = getTagBadgeStyle(tag, tagColors, isDark);
            return (
              <React.Fragment key={tag}>
                {!badgeStyle && <span aria-hidden="true">·</span>}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTag(tag);
                  }}
                  className={
                    badgeStyle
                      ? 'px-1.5 py-0.5 rounded border text-[11px] font-medium cursor-pointer hover:opacity-90 leading-tight'
                      : 'bg-transparent border-0 p-0 text-xs text-inherit cursor-pointer hover:underline'
                  }
                  style={badgeStyle ?? undefined}
                >
                  #<HighlightText text={tag} query={searchQuery} />
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {note.reminderAt && !isBinned && (
          <div className="text-xs mb-1.5 tabular-nums" style={{ color: palette.mutedText }}>
            ⏰ {new Date(note.reminderAt).toLocaleString()}
          </div>
        )}

        {isBinned ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <Button
              size="small"
              type="primary"
              onClick={(e) => {
                e.stopPropagation();
                onRestoreFromBin(note.id);
              }}
              aria-label={`Restore ${note.title || 'Untitled Note'} from Bin`}
            >
              ♻️ Restore
            </Button>

            <Popconfirm
              title="Permanently delete this note?"
              description="This permanently deletes the note and its attachments."
              okText="Delete forever"
              okButtonProps={{ danger: true }}
              onConfirm={() => onPermanentDelete(note.id)}
            >
              <Button
                size="small"
                danger
                onClick={(e) => e.stopPropagation()}
                aria-label={`Permanently delete ${note.title || 'Untitled Note'}`}
              >
                🗑️ Delete Forever
              </Button>
            </Popconfirm>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 flex-wrap">
              <Tooltip title={note.pinned ? 'Unpin note' : 'Pin note'}>
                <Button
                  size="small"
                  type="text"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTogglePin(note);
                  }}
                  aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
                >
                  <span style={{ opacity: note.pinned ? 1 : 0.45 }}>📌</span>
                </Button>
              </Tooltip>

              <Tooltip title={note.favourite ? 'Remove favourite' : 'Favourite'}>
                <Button
                  size="small"
                  type="text"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavourite(note);
                  }}
                  aria-label={note.favourite ? `Unfavourite ${note.title}` : `Favourite ${note.title}`}
                >
                  <span style={{ opacity: note.favourite ? 1 : 0.45 }}>⭐</span>
                </Button>
              </Tooltip>

              {note.type === 'link' && (
                <Tooltip title={note.read ? 'Mark as unread' : 'Mark as read'}>
                  <Button
                    size="small"
                    type="text"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleRead(note);
                    }}
                    aria-label={note.read ? `Mark ${note.title} unread` : `Mark ${note.title} read`}
                  >
                    <span style={{ opacity: note.read ? 1 : 0.45 }}>✅</span>
                  </Button>
                </Tooltip>
              )}

              {(note.articleHtml || note.type === 'link' || note.type === 'clip') && (
                <Tooltip title="Open offline Reader View">
                  <Button
                    size="small"
                    type="text"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenReader(note);
                    }}
                    aria-label={`Open reader view for ${note.title}`}
                  >
                    📖
                  </Button>
                </Tooltip>
              )}

              <Tooltip title={note.archived ? 'Unarchive note' : 'Archive note'}>
                <Button
                  size="small"
                  type="text"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleArchive(note);
                  }}
                  aria-label={note.archived ? `Unarchive ${note.title}` : `Archive ${note.title}`}
                >
                  🗄️
                </Button>
              </Tooltip>

              <Tooltip title="Duplicate note">
                <Button
                  size="small"
                  type="text"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicate(note);
                  }}
                  aria-label={`Duplicate ${note.title || 'Untitled Note'}`}
                >
                  📄
                </Button>
              </Tooltip>

              <Tooltip title="Edit note">
                <Button
                  size="small"
                  type="text"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenEditor(note);
                  }}
                  aria-label={`Edit ${note.title || 'Untitled Note'}`}
                >
                  ✏️
                </Button>
              </Tooltip>
            </div>

            <Tooltip title="Move to Recycle Bin">
              <Button
                size="small"
                type="text"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveToBin(note.id);
                }}
                aria-label={`Move ${note.title || 'Untitled Note'} to Bin`}
              >
                🗑️
              </Button>
            </Tooltip>
          </div>
        )}
      </div>

      {!isOverlay && onResizeNote && (
        <div
          className="sticky-resize-handle"
          onPointerDown={handleResizePointerDown}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onResizeNote(note.id, null, null);
          }}
          title="Drag to resize note (double-click to reset size)"
          aria-label={`Resize ${note.title || 'Untitled Note'}`}
          role="separator"
        >
          ◢
        </div>
      )}
    </article>
  );
};

