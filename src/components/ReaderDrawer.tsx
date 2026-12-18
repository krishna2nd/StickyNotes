import React, { useMemo } from 'react';
import { Button, Drawer, Space } from 'antd';
import DOMPurify from 'dompurify';
import { MarkdownDisplay } from '../plugins/MarkdownPlugin';
import type { Note } from '../types/models';
import { extractDomain } from '../utils/reading';

interface ReaderDrawerProps {
  note: Note | null;
  open: boolean;
  onClose: () => void;
  onToggleRead: (note: Note) => void;
  onToggleFavourite: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
}

export const ReaderDrawer: React.FC<ReaderDrawerProps> = ({
  note,
  open,
  onClose,
  onToggleRead,
  onToggleFavourite,
  onToggleArchive,
}) => {
  const sanitizedHtml = useMemo(() => {
    if (!note?.articleHtml) return '';
    return DOMPurify.sanitize(note.articleHtml, {
      ADD_ATTR: ['target', 'rel', 'referrerpolicy'],
    });
  }, [note?.articleHtml]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={typeof window !== 'undefined' && window.innerWidth < 768 ? '100vw' : 720}
      title={
        <div className="flex items-center gap-2">
          <span aria-hidden="true">📖</span>
          <span>Offline Reader View</span>
        </div>
      }
      extra={
        note && (
          <Space size="small">
            {note.type === 'link' && (
              <Button size="small" onClick={() => onToggleRead(note)}>
                {note.read ? '✅ Read' : 'Mark as read'}
              </Button>
            )}
            <Button size="small" onClick={() => onToggleFavourite(note)}>
              {note.favourite ? '⭐ Favourited' : '☆ Favourite'}
            </Button>
            <Button size="small" onClick={() => onToggleArchive(note)}>
              {note.archived ? 'Restore' : '🗄️ Archive'}
            </Button>
            {note.url && (
              <Button
                size="small"
                type="primary"
                href={note.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                🌐 Open
              </Button>
            )}
          </Space>
        )
      }
    >
      {note && (
        <article className="max-w-2xl mx-auto space-y-4">
          <h1 className="text-2xl font-bold leading-tight m-0">
            {note.title || 'Saved Article'}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-xs opacity-75">
            {note.url && <span>{extractDomain(note.url)}</span>}
            {note.readingTimeMin > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{note.readingTimeMin} min read</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Saved {new Date(note.createdAt).toLocaleDateString()}</span>
          </div>

          <hr className="border-black/10 dark:border-white/10" />

          {sanitizedHtml ? (
            <div
              className="sd-prose text-base leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
            />
          ) : (
            <MarkdownDisplay value={note.body} />
          )}
        </article>
      )}
    </Drawer>
  );
};
