import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  ColorPicker,
  DatePicker,
  Drawer,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Tooltip,
  message,
} from 'antd';
import dayjs from 'dayjs';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import {
  AttachmentsRepo,
  GroupsRepo,
  ImportanceRepo,
  MAX_ATTACHMENT_BYTES,
  NotesRepo,
  SettingsRepo,
} from '../db/repositories';
import { getAllContentPlugins, getContentPlugin } from '../plugins/contentTypes';
import type { Attachment, ContentTypeId, Group, ImportanceLevel, Note, TriageDecisionResult } from '../types/models';
import { scheduleNoteReminder } from '../utils/chromeApi';
import {
  PRIORITY_COLOR_PRESETS,
  TAG_COLOR_PRESETS,
  getTagBadgeStyle,
} from '../utils/color';

interface NoteEditorDrawerProps {
  note: Note | null;
  open: boolean;
  onClose: () => void;
  groups: Group[];
  importanceLevels: ImportanceLevel[];
  allTags: string[];
  tagColors?: Record<string, string>;
  isDark: boolean;
}

export const NoteEditorDrawer: React.FC<NoteEditorDrawerProps> = ({
  note,
  open,
  onClose,
  groups,
  importanceLevels,
  allTags,
  tagColors,
  isDark,
}) => {
  const [msgApi, contextHolder] = message.useMessage();
  const [draft, setDraft] = useState<Note | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [splitMode, setSplitMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [newGroupName, setNewGroupName] = useState('');
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageResult, setTriageResult] = useState<TriageDecisionResult | null>(null);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [resolvedAttachments, setResolvedAttachments] = useState<Record<string, string>>({});

  const saveTimerRef = useRef<number | null>(null);
  const lastNoteIdRef = useRef<string | null>(null);

  const attachments = useLiveQuery(
    () =>
      draft
        ? db.attachments.where('noteId').equals(draft.id).toArray()
        : Promise.resolve<Attachment[]>([]),
    [draft?.id],
    [] as Attachment[],
  );

  useEffect(() => {
    if (note && open) {
      if (lastNoteIdRef.current !== note.id) {
        setDraft(note);
        setSaveState('saved');
        setTriageResult(null);
        setTriageError(null);
        lastNoteIdRef.current = note.id;
      }
    } else if (!open) {
      lastNoteIdRef.current = null;
    }
  }, [note, open]);

  useEffect(() => {
    const objectUrls: string[] = [];
    const map: Record<string, string> = {};
    for (const att of attachments) {
      const url = URL.createObjectURL(att.blob);
      objectUrls.push(url);
      map[att.id] = url;
    }
    setResolvedAttachments(map);
    return () => {
      for (const u of objectUrls) URL.revokeObjectURL(u);
    };
  }, [attachments]);

  const flushSave = useCallback(async (nextNote: Note) => {
    setSaveState('saving');
    await NotesRepo.update(nextNote.id, {
      title: nextNote.title,
      body: nextNote.body,
      contentType: nextNote.contentType,
      importanceId: nextNote.importanceId,
      groupId: nextNote.groupId,
      tags: nextNote.tags,
      pinned: nextNote.pinned,
      archived: nextNote.archived,
      favourite: nextNote.favourite,
      read: nextNote.read,
      url: nextNote.url,
      reminderAt: nextNote.reminderAt,
    });
    await scheduleNoteReminder(nextNote.id, nextNote.title, nextNote.reminderAt);
    setSaveState('saved');
  }, []);

  const updateDraft = useCallback(
    (patch: Partial<Note>, immediate = false) => {
      setDraft((prev) => {
        if (!prev) return prev;
        const updated: Note = { ...prev, ...patch, updatedAt: Date.now() };
        setSaveState('saving');
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
        }
        if (immediate) {
          void flushSave(updated);
        } else {
          saveTimerRef.current = window.setTimeout(() => {
            void flushSave(updated);
          }, 500);
        }
        return updated;
      });
    },
    [flushSave],
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const plugins = useMemo(() => getAllContentPlugins(), []);
  const activePlugin = useMemo(
    () => getContentPlugin(draft?.contentType),
    [draft?.contentType],
  );
  const EditorComponent = activePlugin.EditorComponent;
  const DisplayComponent = activePlugin.DisplayComponent;

  const handleUploadImage = async (file: File): Promise<string> => {
    if (!draft) throw new Error('No active note');
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`Image "${file.name}" exceeds the 5 MB attachment limit.`);
    }
    const created = await AttachmentsRepo.add(draft.id, {
      name: file.name,
      type: file.type,
      size: file.size,
      blob: file,
    });
    return `attachment://${created.id}`;
  };

  const handleCreateQuickGroup = async () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    const created = await GroupsRepo.create(trimmed, '#1677ff');
    setNewGroupName('');
    updateDraft({ groupId: created.id }, true);
    msgApi.success(`Created group "${created.name}"`);
  };

  const handleRunDecisionTriage = async () => {
    if (!draft) return;
    setTriageLoading(true);
    setTriageError(null);
    try {
      const response = await fetch('/api/decisions/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: [
            {
              id: draft.id,
              title: draft.title,
              body: draft.body,
              url: draft.url,
              type: draft.type,
              tags: draft.tags,
            },
          ],
          groups: groups.map((g) => ({ id: g.id, name: g.name })),
        }),
      });
      const payload = (await response.json()) as {
        results?: TriageDecisionResult[];
        error?: string;
      };
      if (!response.ok || !payload.results?.[0]) {
        throw new Error(payload.error || 'Failed to analyze note with Gemini Decision 2.');
      }
      setTriageResult(payload.results[0]);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Decision analysis failed.');
    } finally {
      setTriageLoading(false);
    }
  };

  const handleApplyTriage = () => {
    if (!triageResult) return;
    updateDraft(
      {
        importanceId: triageResult.suggestedImportanceId,
        groupId: triageResult.suggestedGroupId,
      },
      true,
    );
    msgApi.success('Applied suggested group and importance.');
  };

  const handleToggleChecklistInPreview = (checkboxIndex: number) => {
    if (!draft) return;
    let current = -1;
    const nextBody = draft.body.replace(/- \[([ xX])\]/g, (match, state: string) => {
      current += 1;
      if (current === checkboxIndex) {
        return state.toLowerCase() === 'x' ? '- [ ]' : '- [x]';
      }
      return match;
    });
    updateDraft({ body: nextBody });
  };

  const drawerWidth =
    typeof window !== 'undefined' && window.innerWidth < 768 ? '100vw' : '84vw';

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={drawerWidth}
      destroyOnHidden={false}
      title={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span aria-hidden="true">✏️</span>
            <span>{draft?.type === 'clip' ? 'Clipped Note' : draft?.type === 'link' ? 'Saved Link' : 'Sticky Note Editor'}</span>
            <span className="text-xs opacity-65 font-normal">
              {saveState === 'saving' ? 'Saving...' : 'Saved ✓'}
            </span>
          </div>

          <Space size="small" wrap>
            <Select
              size="small"
              value={draft?.contentType ?? 'markdown'}
              onChange={(val: ContentTypeId) => updateDraft({ contentType: val }, true)}
              style={{ minWidth: 155 }}
              options={plugins.map((p) => ({
                value: p.id,
                label: (
                  <span>
                    {p.icon} {p.label}
                  </span>
                ),
              }))}
              aria-label="Select note content type"
            />

            <Segmented
              size="small"
              value={splitMode}
              onChange={(val) => setSplitMode(val as 'split' | 'edit' | 'preview')}
              options={[
                { label: '◫ Side by side', value: 'split' },
                { label: '✏️ Edit', value: 'edit' },
                { label: '👁️ Preview', value: 'preview' },
              ]}
            />

            <Button
              size="small"
              loading={triageLoading}
              onClick={handleRunDecisionTriage}
            >
              🎯 Smart Score
            </Button>
          </Space>
        </div>
      }
      footer={
        draft && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {draft.deletedAt != null ? (
                <>
                  <Button
                    type="primary"
                    onClick={async () => {
                      await NotesRepo.restoreFromBin(draft.id);
                      msgApi.success('Note restored from Recycle Bin.');
                      onClose();
                    }}
                  >
                    ♻️ Restore Note
                  </Button>
                  <Popconfirm
                    title="Permanently delete this note?"
                    description="This permanently deletes the note and its local attachments."
                    okText="Delete forever"
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      await NotesRepo.remove(draft.id);
                      onClose();
                    }}
                  >
                    <Button danger>🗑️ Delete Forever</Button>
                  </Popconfirm>
                </>
              ) : (
                <Button
                  danger
                  onClick={async () => {
                    await NotesRepo.moveToBin(draft.id);
                    await scheduleNoteReminder(draft.id, '', null);
                    onClose();
                  }}
                >
                  🗑️ Move to Bin
                </Button>
              )}

              <Button
                onClick={async () => {
                  const copy = await NotesRepo.create({
                    type: draft.type,
                    contentType: draft.contentType,
                    title: draft.title ? `${draft.title} (Copy)` : 'Untitled Copy',
                    body: draft.body,
                    importanceId: draft.importanceId,
                    groupId: draft.groupId,
                    tags: [...draft.tags],
                    url: draft.url,
                    favicon: draft.favicon,
                  });
                  msgApi.success(`Duplicated "${copy.title}".`);
                }}
              >
                📄 Duplicate
              </Button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs opacity-65 tabular-nums">
                {draft.body.trim() ? draft.body.trim().split(/\s+/).length : 0} words ·{' '}
                {draft.body.length} chars
              </span>
              <Button
                type="primary"
                onClick={async () => {
                  await flushSave(draft);
                  onClose();
                }}
              >
                Done
              </Button>
            </div>
          </div>
        )
      }
    >
      {contextHolder}
      {draft && (
        <div className="flex flex-col gap-4 h-full">
          <Input
            size="large"
            value={draft.title}
            onChange={(e) => updateDraft({ title: e.target.value })}
            placeholder="Note title..."
            className="text-lg font-semibold"
            aria-label="Note title"
          />

          {triageError && (
            <Alert
              type="error"
              showIcon
              closable
              onClose={() => setTriageError(null)}
              title={triageError}
            />
          )}

          {triageResult && (
            <Alert
              type="info"
              showIcon
              title={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs space-x-3">
                    <span>
                      <strong>Priority:</strong> {triageResult.priorityLabel} ({triageResult.priorityScore.toFixed(1)}/4)
                    </span>
                    <span>·</span>
                    <span>
                      <strong>Actionable:</strong> {triageResult.isActionable ? 'Yes' : 'No'} (
                      {Math.round(triageResult.actionableProbability * 100)}%)
                    </span>
                    <span>·</span>
                    <span>
                      <strong>Suggested Group:</strong>{' '}
                      {groups.find((g) => g.id === triageResult.suggestedGroupId)?.name ?? 'Inbox'}
                    </span>
                    <span>·</span>
                    <span>
                      <strong>Importance:</strong> {triageResult.suggestedImportanceId}
                    </span>
                  </div>
                  <Button size="small" type="primary" onClick={handleApplyTriage}>
                    Apply Suggestions
                  </Button>
                </div>
              }
            />
          )}

          {/* Side-by-side Editor + Preview Workspace */}
          <div
            className="grid gap-3 border rounded-lg overflow-hidden"
            style={{
              gridTemplateColumns:
                splitMode === 'split' ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
              minHeight: 380,
              height: '52vh',
              borderColor: isDark ? '#232632' : '#d9dce3',
            }}
          >
            {splitMode !== 'preview' && (
              <div
                className="flex flex-col h-full overflow-hidden border-r"
                style={{ borderColor: isDark ? '#232632' : '#d9dce3' }}
              >
                <EditorComponent
                  value={draft.body}
                  onChange={(nextVal) => updateDraft({ body: nextVal })}
                  onUploadImage={handleUploadImage}
                  resolvedAttachments={resolvedAttachments}
                  onTogglePreview={() =>
                    setSplitMode((prev) => (prev === 'preview' ? 'split' : 'preview'))
                  }
                  isDark={isDark}
                />
              </div>
            )}

            {splitMode !== 'edit' && (
              <div className="h-full p-4 mac-scroll overflow-y-auto">
                <DisplayComponent
                  value={draft.body}
                  isDark={isDark}
                  resolvedAttachments={resolvedAttachments}
                  onToggleChecklist={handleToggleChecklistInPreview}
                />
              </div>
            )}
          </div>

          {/* Attachments strip if any */}
          {attachments.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold opacity-75">
                📎 Local Attachments ({attachments.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 border rounded px-2 py-1 text-xs"
                    style={{ borderColor: isDark ? '#232632' : '#d9dce3' }}
                  >
                    <span className="truncate max-w-[160px]">{att.name}</span>
                    <span className="opacity-60 tabular-nums">
                      {(att.size / 1024).toFixed(0)} KB
                    </span>
                    <Button
                      size="small"
                      type="text"
                      onClick={() => AttachmentsRepo.remove(att.id)}
                      aria-label={`Remove attachment ${att.name}`}
                    >
                      🗑️
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Note Properties Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Importance</div>
              <div className="flex flex-wrap items-center gap-2">
                {importanceLevels.map((lvl) => {
                  const selected = draft.importanceId === lvl.id;
                  return (
                    <Tooltip key={lvl.id} title={`${lvl.glyph} ${lvl.label}`}>
                      <button
                        type="button"
                        onClick={() => updateDraft({ importanceId: lvl.id }, true)}
                        aria-label={`Set importance to ${lvl.label}`}
                        aria-pressed={selected}
                        className="w-7 h-7 rounded-full cursor-pointer transition-transform hover:scale-110 flex items-center justify-center"
                        style={{
                          backgroundColor: lvl.color,
                          border: selected ? '2px solid currentColor' : '2px solid transparent',
                          boxShadow: selected ? '0 0 0 2px #1677ff' : 'none',
                        }}
                      >
                        <span className="sr-only">{lvl.label}</span>
                      </button>
                    </Tooltip>
                  );
                })}
                <span className="text-xs opacity-80 ml-1">
                  {importanceLevels.find((l) => l.id === draft.importanceId)?.glyph}{' '}
                  {importanceLevels.find((l) => l.id === draft.importanceId)?.label}
                </span>
                {(() => {
                  const activeLvl = importanceLevels.find((l) => l.id === draft.importanceId);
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

            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Group (Coloured Bookmark 🔖)</div>
              <Select
                value={draft.groupId ?? '__inbox__'}
                onChange={(val) => updateDraft({ groupId: val === '__inbox__' ? null : val }, true)}
                className="w-full"
                popupRender={(menu) => (
                  <>
                    {menu}
                    <div className="p-2 border-t flex gap-1.5" style={{ borderColor: isDark ? '#232632' : '#e5e7eb' }}>
                      <Input
                        size="small"
                        placeholder="New group name..."
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        onPressEnter={handleCreateQuickGroup}
                      />
                      <Button size="small" type="primary" onClick={handleCreateQuickGroup}>
                        ➕ Add
                      </Button>
                    </div>
                  </>
                )}
                options={[
                  { value: '__inbox__', label: '📥 Inbox (No group)' },
                  ...groups.map((g) => ({
                    value: g.id,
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
                  })),
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Tags &amp; Custom Colours</div>
              <Select
                mode="tags"
                value={draft.tags}
                onChange={(nextTags: string[]) => updateDraft({ tags: nextTags })}
                placeholder="Add tags..."
                className="w-full"
                options={allTags.map((t) => ({ value: t, label: `#${t}` }))}
                tagRender={({ label, value: tagVal, closable, onClose: onTagClose }) => {
                  const badge = getTagBadgeStyle(String(tagVal), tagColors, isDark);
                  return (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 mr-1 my-0.5 rounded border text-xs"
                      style={
                        badge ?? {
                          backgroundColor: isDark ? '#1e2230' : '#f3f4f6',
                          borderColor: isDark ? '#2e3446' : '#d1d5db',
                        }
                      }
                    >
                      <span>{label}</span>
                      {closable && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onClick={onTagClose}
                          className="bg-transparent border-0 p-0 text-inherit cursor-pointer opacity-70 hover:opacity-100 leading-none"
                          aria-label={`Remove tag ${String(tagVal)}`}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  );
                }}
              />
              {draft.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {draft.tags.map((tag) => {
                    const currentHex = tagColors?.[tag] ?? '#1677ff';
                    return (
                      <div key={tag} className="inline-flex items-center gap-1 text-[11px]">
                        <ColorPicker
                          size="small"
                          value={currentHex}
                          presets={[{ label: 'Tag Palette', colors: TAG_COLOR_PRESETS }]}
                          onChange={(c) => {
                            const nextColors = { ...(tagColors ?? {}), [tag]: c.toHexString() };
                            void SettingsRepo.update({ tagColors: nextColors });
                          }}
                        />
                        <span className="opacity-80">#{tag}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold">⏰ Reminder</div>
              <DatePicker
                showTime
                className="w-full"
                value={draft.reminderAt ? dayjs(draft.reminderAt) : null}
                onChange={(d) => updateDraft({ reminderAt: d ? d.valueOf() : null }, true)}
              />
            </div>

            {(draft.type === 'clip' || draft.type === 'link' || draft.url) && (
              <div className="space-y-1.5 md:col-span-2">
                <div className="text-xs font-semibold">🌐 Source URL</div>
                <Input
                  value={draft.url}
                  onChange={(e) => updateDraft({ url: e.target.value })}
                  placeholder="https://..."
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <div className="flex items-center gap-2">
              <Switch
                size="small"
                checked={draft.pinned}
                onChange={(checked) => updateDraft({ pinned: checked }, true)}
              />
              <span className="text-sm">📌 Pinned</span>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                size="small"
                checked={draft.favourite}
                onChange={(checked) => updateDraft({ favourite: checked }, true)}
              />
              <span className="text-sm">⭐ Favourite</span>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                size="small"
                checked={draft.archived}
                onChange={(checked) => updateDraft({ archived: checked }, true)}
              />
              <span className="text-sm">🗄️ Archived</span>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
};
