import React, { useMemo, useState } from 'react';
import { Alert, Button, Modal, Progress, Radio, Space, Table, message } from 'antd';
import { NotesRepo } from '../db/repositories';
import type { Group, ImportanceLevel, Note, TriageDecisionResult } from '../types/models';

interface SmartTriageModalProps {
  open: boolean;
  onClose: () => void;
  notes: Note[];
  groups: Group[];
  importanceLevels: ImportanceLevel[];
  selectedNoteIds: string[];
}

export const SmartTriageModal: React.FC<SmartTriageModalProps> = ({
  open,
  onClose,
  notes,
  groups,
  importanceLevels,
  selectedNoteIds,
}) => {
  const [msgApi, contextHolder] = message.useMessage();
  const [scope, setScope] = useState<'inbox' | 'active' | 'selected'>('active');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<TriageDecisionResult[]>([]);

  const targetNotes = useMemo(() => {
    const active = notes.filter((n) => !n.archived);
    if (scope === 'selected' && selectedNoteIds.length > 0) {
      const set = new Set(selectedNoteIds);
      return active.filter((n) => set.has(n.id)).slice(0, 12);
    }
    if (scope === 'inbox') {
      return active.filter((n) => n.groupId === null).slice(0, 12);
    }
    return active.slice(0, 12);
  }, [notes, scope, selectedNoteIds]);

  const noteMap = useMemo(() => {
    const m = new Map<string, Note>();
    for (const n of notes) m.set(n.id, n);
    return m;
  }, [notes]);

  const groupMap = useMemo(() => {
    const m = new Map<string, Group>();
    for (const g of groups) m.set(g.id, g);
    return m;
  }, [groups]);

  const importanceMap = useMemo(() => {
    const m = new Map<string, ImportanceLevel>();
    for (const l of importanceLevels) m.set(l.id, l);
    return m;
  }, [importanceLevels]);

  const handleAnalyze = async () => {
    if (targetNotes.length === 0) {
      msgApi.warning('No notes found in the selected scope.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/decisions/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: targetNotes.map((n) => ({
            id: n.id,
            title: n.title,
            body: n.body,
            url: n.url,
            type: n.type,
            tags: n.tags,
          })),
          groups: groups.map((g) => ({ id: g.id, name: g.name })),
        }),
      });
      const data = (await response.json()) as {
        results?: TriageDecisionResult[];
        error?: string;
      };
      if (!response.ok || !data.results) {
        throw new Error(data.error || 'Smart Triage request failed.');
      }
      setResults(data.results.sort((a, b) => b.priorityScore - a.priorityScore));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Smart Triage failed.');
    } finally {
      setLoading(false);
    }
  };

  const applyOne = async (row: TriageDecisionResult) => {
    await NotesRepo.update(row.noteId, {
      importanceId: row.suggestedImportanceId,
      groupId: row.suggestedGroupId,
    });
    msgApi.success('Applied suggested category and importance.');
  };

  const applyAll = async () => {
    for (const row of results) {
      await NotesRepo.update(row.noteId, {
        importanceId: row.suggestedImportanceId,
        groupId: row.suggestedGroupId,
      });
    }
    msgApi.success(`Updated ${results.length} notes.`);
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title="🎯 Smart Triage — Sort, Score & Categorize"
      width={860}
    >
      {contextHolder}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Radio.Group value={scope} onChange={(e) => setScope(e.target.value)}>
            <Radio.Button value="active">Active Notes ({Math.min(12, notes.filter((n) => !n.archived).length)})</Radio.Button>
            <Radio.Button value="inbox">Inbox Only</Radio.Button>
            <Radio.Button value="selected" disabled={selectedNoteIds.length === 0}>
              Selected ({selectedNoteIds.length})
            </Radio.Button>
          </Radio.Group>

          <Space>
            {results.length > 0 && (
              <Button onClick={applyAll}>✅ Apply All Suggestions</Button>
            )}
            <Button type="primary" loading={loading} onClick={handleAnalyze}>
              🎯 Score &amp; Categorize ({targetNotes.length})
            </Button>
          </Space>
        </div>

        {error && <Alert type="error" showIcon title={error} />}

        <Table
          size="small"
          rowKey="noteId"
          loading={loading}
          dataSource={results}
          pagination={false}
          locale={{
            emptyText: 'Click "Score & Categorize" to rank priority, detect actionable items, and suggest bookmark groups.',
          }}
          columns={[
            {
              title: 'Note',
              dataIndex: 'noteId',
              render: (id: string) => (
                <span className="font-medium">{noteMap.get(id)?.title || 'Untitled'}</span>
              ),
            },
            {
              title: 'Priority Score',
              dataIndex: 'priorityScore',
              render: (score: number, row: TriageDecisionResult) => (
                <div className="min-w-[140px] space-y-1">
                  <div className="text-xs font-medium tabular-nums">
                    {row.priorityLabel} ({score.toFixed(1)}/4)
                  </div>
                  <Progress
                    percent={Math.round(row.priorityNormalized * 100)}
                    size="small"
                    showInfo={false}
                  />
                </div>
              ),
            },
            {
              title: 'Actionable',
              dataIndex: 'isActionable',
              render: (yes: boolean, row: TriageDecisionResult) => (
                <span className="text-xs tabular-nums">
                  {yes ? '✅ Yes' : '📄 Reference'} ({Math.round(row.actionableProbability * 100)}%)
                </span>
              ),
            },
            {
              title: 'Suggested Group',
              dataIndex: 'suggestedGroupId',
              render: (gid: string | null, row: TriageDecisionResult) => {
                const grp = gid ? groupMap.get(gid) : null;
                return (
                  <span className="text-xs">
                    {grp ? `🔖 ${grp.name}` : '📥 Inbox'} ({Math.round(row.groupConfidence * 100)}%)
                  </span>
                );
              },
            },
            {
              title: 'Importance',
              dataIndex: 'suggestedImportanceId',
              render: (impId: string) => {
                const lvl = importanceMap.get(impId);
                return (
                  <span className="text-xs">
                    {lvl?.glyph ?? '⚪'} {lvl?.label ?? impId}
                  </span>
                );
              },
            },
            {
              title: 'Action',
              key: 'apply',
              render: (_: unknown, row: TriageDecisionResult) => (
                <Button size="small" onClick={() => void applyOne(row)}>
                  Apply
                </Button>
              ),
            },
          ]}
        />
      </div>
    </Modal>
  );
};
