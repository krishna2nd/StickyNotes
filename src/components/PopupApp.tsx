import React, { useMemo, useState } from 'react';
import { Alert, Button, ColorPicker, Divider, Input, Select, Space, Tooltip, message } from 'antd';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { GroupsRepo, ImportanceRepo, NotesRepo } from '../db/repositories';
import { DEFAULT_IMPORTANCE_LEVELS } from '../db/seed';
import type { ContentTypeId, Note } from '../types/models';
import {
  extractActiveTabContent,
  isExtensionContext,
  openDashboardInExtension,
} from '../utils/chromeApi';
import { PRIORITY_COLOR_PRESETS } from '../utils/color';
import { findDuplicateUrlNote } from '../utils/reading';

const { TextArea } = Input;

interface PopupAppProps {
  onSaved?: (note: Note) => void;
  onOpenNoteInDashboard?: (note: Note) => void;
}

export const PopupApp: React.FC<PopupAppProps> = ({ onSaved, onOpenNoteInDashboard }) => {
  const [msgApi, contextHolder] = message.useMessage();
  const groups = useLiveQuery(() => db.groups.orderBy('order').toArray(), [], []);
  const notes = useLiveQuery(() => db.notes.toArray(), [], []);
  const importanceLevels = useLiveQuery(
    () => db.importanceLevels.orderBy('rank').toArray(),
    [],
    DEFAULT_IMPORTANCE_LEVELS,
  );

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [contentType, setContentType] = useState<ContentTypeId>('markdown');
  const [importanceId, setImportanceId] = useState('medium');
  const [groupId, setGroupId] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [newGroupName, setNewGroupName] = useState('');
  const [clipping, setClipping] = useState(false);
  const [duplicateNote, setDuplicateNote] = useState<Note | null>(null);
  const [manualClipUrl, setManualClipUrl] = useState('');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [notes]);

  const handleQuickSave = async () => {
    if (!title.trim() && !body.trim()) {
      msgApi.warning('Write a title or note body first.');
      return;
    }
    const created = await NotesRepo.create({
      type: 'note',
      contentType,
      title: title.trim() || 'Quick Note',
      body: body.trim(),
      importanceId,
      groupId,
      tags,
    });
    setTitle('');
    setBody('');
    setTags([]);
    setDuplicateNote(null);
    msgApi.success('Saved to StickyDiary!');
    onSaved?.(created);
  };

  const handleAddGroup = async () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    const created = await GroupsRepo.create(trimmed, '#1677ff');
    setGroupId(created.id);
    setNewGroupName('');
    msgApi.success(`Group "${created.name}" added.`);
  };

  const handleClipOrReadLater = async (mode: 'clip' | 'link') => {
    setClipping(true);
    setDuplicateNote(null);
    try {
      const payload = isExtensionContext()
        ? await extractActiveTabContent()
        : {
            type: mode,
            title: title.trim() || document.title || 'Clipped Web Page',
            url: manualClipUrl.trim() || window.location.href,
            favicon: '',
            selectedText: body.trim(),
            excerpt: body.trim().slice(0, 200) || 'Captured from browser preview.',
            articleHtml: `<article><h2>${title.trim() || document.title}</h2><p>${body.trim() || 'Captured page content.'}</p></article>`,
            articleText: body.trim() || 'Captured page content.',
            readingTimeMin: 2,
            capturedAt: Date.now(),
          };

      if (!payload) {
        msgApi.error('Could not access active tab content.');
        return;
      }

      if (mode === 'link' && payload.url) {
        const dup = findDuplicateUrlNote(notes, payload.url);
        if (dup) {
          setDuplicateNote(dup);
          msgApi.warning('Already saved in Read Later!');
          return;
        }
      }

      const created = await NotesRepo.create({
        type: mode,
        contentType: 'markdown',
        title: title.trim() || payload.title,
        body: payload.selectedText || payload.articleText || payload.excerpt,
        url: payload.url,
        favicon: payload.favicon,
        excerpt: payload.excerpt,
        readingTimeMin: payload.readingTimeMin,
        articleHtml: payload.articleHtml,
        importanceId: mode === 'clip' ? importanceId : 'none',
        groupId,
        tags: Array.from(new Set([...tags, mode === 'clip' ? 'clip' : 'read-later'])),
      });

      msgApi.success(mode === 'clip' ? '✂️ Page clipped!' : '📖 Saved for later!');
      onSaved?.(created);
    } finally {
      setClipping(false);
    }
  };

  return (
    <div className="w-[360px] max-w-full p-3 space-y-3">
      {contextHolder}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-bold text-base">
          <span aria-hidden="true">📌</span>
          <span>StickyDiary</span>
        </div>
        <Button
          size="small"
          type="link"
          onClick={() => {
            if (onOpenNoteInDashboard && notes[0]) {
              onOpenNoteInDashboard(notes[0]);
            } else {
              void openDashboardInExtension();
            }
          }}
        >
          Dashboard ↗
        </Button>
      </div>

      {duplicateNote && (
        <Alert
          type="warning"
          showIcon
          title="Already saved"
          description={
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate">{duplicateNote.title || duplicateNote.url}</span>
              <Button
                size="small"
                type="link"
                onClick={() => {
                  if (onOpenNoteInDashboard) {
                    onOpenNoteInDashboard(duplicateNote);
                  } else {
                    void openDashboardInExtension('read-later', duplicateNote.id);
                  }
                }}
              >
                Open
              </Button>
            </div>
          }
        />
      )}

      <div className="space-y-2">
        <Input
          placeholder="Quick note title..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Quick note title"
        />

        <TextArea
          rows={4}
          placeholder="Write a note, checklist (- [ ] task), or paste snippet..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-label="Quick note body"
        />

        {/* Importance Colour Swatches */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium opacity-75">Importance</span>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {importanceLevels.map((lvl) => {
              const active = importanceId === lvl.id;
              return (
                <Tooltip key={lvl.id} title={`${lvl.glyph} ${lvl.label}`}>
                  <button
                    type="button"
                    onClick={() => setImportanceId(lvl.id)}
                    aria-label={`Importance ${lvl.label}`}
                    aria-pressed={active}
                    className="w-6 h-6 rounded-full cursor-pointer"
                    style={{
                      backgroundColor: lvl.color,
                      border: active ? '2px solid currentColor' : '2px solid transparent',
                      boxShadow: active ? '0 0 0 2px #1677ff' : 'none',
                    }}
                  />
                </Tooltip>
              );
            })}
            {(() => {
              const activeLvl = importanceLevels.find((l) => l.id === importanceId);
              if (!activeLvl) return null;
              return (
                <Tooltip title={`Customise colour for "${activeLvl.label}"`}>
                  <ColorPicker
                    size="small"
                    value={activeLvl.color}
                    presets={[{ label: 'Priority Palette', colors: PRIORITY_COLOR_PRESETS }]}
                    onChange={(c) =>
                      void ImportanceRepo.updateLevel(activeLvl.id, { color: c.toHexString() })
                    }
                  />
                </Tooltip>
              );
            })()}
          </div>
        </div>

        {/* Group selector with inline + New group */}
        <Select
          className="w-full"
          value={groupId ?? '__inbox__'}
          onChange={(val) => setGroupId(val === '__inbox__' ? null : val)}
          popupRender={(menu) => (
            <>
              {menu}
              <div className="p-1.5 border-t flex gap-1">
                <Input
                  size="small"
                  placeholder="➕ New group..."
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onPressEnter={handleAddGroup}
                />
                <Button size="small" type="primary" onClick={handleAddGroup}>
                  Add
                </Button>
              </div>
            </>
          )}
          options={[
            { value: '__inbox__', label: '📥 Inbox (No group)' },
            ...groups.map((g) => ({ value: g.id, label: `🔖 ${g.name}` })),
          ]}
          aria-label="Select group"
        />

        <div className="grid grid-cols-2 gap-2">
          <Select
            mode="tags"
            placeholder="Tags..."
            value={tags}
            onChange={setTags}
            options={allTags.map((t) => ({ value: t, label: `#${t}` }))}
            aria-label="Tags"
          />
          <Select
            value={contentType}
            onChange={(v: ContentTypeId) => setContentType(v)}
            options={[
              { value: 'markdown', label: '📝 Markdown' },
              { value: 'html', label: '🌐 Rich HTML' },
              { value: 'json', label: '{ } JSON' },
              { value: 'plain', label: '📄 Plain' },
              { value: 'image', label: '🖼️ Image' },
            ]}
            aria-label="Note content type"
          />
        </div>

        <Button type="primary" block onClick={handleQuickSave}>
          ✅ Save Sticky Note
        </Button>
      </div>

      <Divider className="my-2" />

      <div className="space-y-2">
        {!isExtensionContext() && (
          <Input
            size="small"
            placeholder="URL to clip or save for later (optional)..."
            value={manualClipUrl}
            onChange={(e) => setManualClipUrl(e.target.value)}
            aria-label="URL to clip"
          />
        )}
        <Space className="w-full grid grid-cols-2 gap-2">
          <Button block loading={clipping} onClick={() => void handleClipOrReadLater('clip')}>
            ✂️ Clip this page
          </Button>
          <Button block loading={clipping} onClick={() => void handleClipOrReadLater('link')}>
            📖 Save for later
          </Button>
        </Space>
      </div>
    </div>
  );
};
