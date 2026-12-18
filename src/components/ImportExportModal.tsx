import React, { useState } from 'react';
import { Alert, Button, Modal, Popconfirm, Radio, Select, Space, Tabs, Upload, message } from 'antd';
import { db } from '../db/database';
import type { Group, ImportConflictStrategy } from '../types/models';
import {
  createStickyDiaryZipBlob,
  exportStickyDiaryBackup,
  importStickyDiaryBackup,
  parseZipOrJsonBackup,
  type BackupParseResult,
} from '../utils/exportImport';

interface ImportExportModalProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  selectedNoteIds: string[];
}

export const ImportExportModal: React.FC<ImportExportModalProps> = ({
  open,
  onClose,
  groups,
  selectedNoteIds,
}) => {
  const [msgApi, contextHolder] = message.useMessage();
  const [exportScope, setExportScope] = useState<'all' | 'group' | 'selected'>('all');
  const [exportGroupId, setExportGroupId] = useState<string | null>(groups[0]?.id ?? null);
  const [exporting, setExporting] = useState(false);

  const [parseResult, setParseResult] = useState<BackupParseResult | null>(null);
  const [strategy, setStrategy] = useState<ImportConflictStrategy>('overwrite-newer');
  const [importing, setImporting] = useState(false);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackup = async (format: 'zip' | 'json') => {
    setExporting(true);
    try {
      const scopeOpts = {
        scope: exportScope,
        groupId: exportScope === 'group' ? exportGroupId : undefined,
        noteIds: exportScope === 'selected' ? selectedNoteIds : undefined,
      };
      const today = new Date().toISOString().slice(0, 10);
      if (format === 'zip') {
        const { blob, backup } = await createStickyDiaryZipBlob(db, scopeOpts);
        triggerDownload(blob, `stickydiary-backup-${today}.zip`);
        msgApi.success(
          `Exported zipped backup (${backup.notes.length} notes, ${backup.groups.length} groups).`,
        );
      } else {
        const data = await exportStickyDiaryBackup(db, scopeOpts);
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        triggerDownload(blob, `stickydiary-backup-${today}.json`);
        msgApi.success(`Exported ${data.notes.length} notes and ${data.groups.length} groups.`);
      }
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    try {
      const result = await parseZipOrJsonBackup(file);
      setParseResult(result);
    } catch {
      setParseResult({ ok: false, error: 'Could not read the selected file.' });
    }
    return false; // Prevent Upload HTTP request
  };

  const handleRunImport = async () => {
    if (!parseResult || !parseResult.ok) return;
    setImporting(true);
    try {
      const outcome = await importStickyDiaryBackup(db, parseResult.data, strategy);
      msgApi.success(
        `Imported ${outcome.notesImported} notes and ${outcome.groupsImported} groups.`,
      );
      setParseResult(null);
      onClose();
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Import failed; database was rolled back.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title="📤 Export / 📥 Import StickyDiary Backup"
      width={600}
    >
      {contextHolder}
      <Tabs
        items={[
          {
            key: 'export',
            label: '📤 Export Backup',
            children: (
              <div className="space-y-4 py-2">
                <div className="text-sm opacity-80">
                  Download a versioned StickyDiary backup (.zip or .json) including notes, Recycle
                  Bin items, groups, importance levels, settings, and embedded attachments.
                </div>

                <Radio.Group
                  value={exportScope}
                  onChange={(e) => setExportScope(e.target.value)}
                  className="flex flex-col gap-2"
                >
                  <Radio value="all">Everything (all notes, groups, settings &amp; attachments)</Radio>
                  <Radio value="group" disabled={groups.length === 0}>
                    A single group
                  </Radio>
                  <Radio value="selected" disabled={selectedNoteIds.length === 0}>
                    Selected notes ({selectedNoteIds.length} selected)
                  </Radio>
                </Radio.Group>

                {exportScope === 'group' && groups.length > 0 && (
                  <Select
                    value={exportGroupId ?? undefined}
                    onChange={(val) => setExportGroupId(val)}
                    className="w-full"
                    placeholder="Choose group to export"
                    options={groups.map((g) => ({ value: g.id, label: g.name }))}
                  />
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button loading={exporting} onClick={() => void handleDownloadBackup('json')}>
                    📄 Download JSON
                  </Button>
                  <Button
                    type="primary"
                    loading={exporting}
                    onClick={() => void handleDownloadBackup('zip')}
                  >
                    🗜️ Download Zipped Backup (.zip)
                  </Button>
                </div>
              </div>
            ),
          },
          {
            key: 'import',
            label: '📥 Import Backup',
            children: (
              <div className="space-y-4 py-2">
                <Upload.Dragger
                  accept=".zip,.json,application/zip,application/json"
                  maxCount={1}
                  showUploadList={false}
                  beforeUpload={handleFileUpload}
                >
                  <div className="py-4 space-y-1">
                    <div className="text-2xl" aria-hidden="true">📂</div>
                    <div className="text-sm font-medium">
                      Click or drag a StickyDiary .zip or .json backup file here
                    </div>
                    <div className="text-xs opacity-65">
                      Validated with Zod schema inside a single atomic IndexedDB transaction
                    </div>
                  </div>
                </Upload.Dragger>

                {parseResult && !parseResult.ok && (
                  <Alert type="error" showIcon title={parseResult.error} />
                )}

                {parseResult && parseResult.ok && (
                  <div className="space-y-4">
                    <Alert
                      type="success"
                      showIcon
                      title={`Ready to import: ${parseResult.summary.noteCount} notes, ${parseResult.summary.groupCount} groups, ${parseResult.summary.tagCount} tags, ${parseResult.summary.attachmentCount} attachments`}
                      description={`Backup exported at ${new Date(parseResult.summary.exportedAt).toLocaleString()}`}
                    />

                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold">Conflict Strategy</div>
                      <Radio.Group
                        value={strategy}
                        onChange={(e) => setStrategy(e.target.value)}
                        className="flex flex-col gap-2"
                      >
                        <Radio value="skip-existing">Merge (skip existing IDs)</Radio>
                        <Radio value="overwrite-newer">Merge (overwrite if newer)</Radio>
                        <Radio value="replace-all">Replace all (wipes current data first)</Radio>
                      </Radio.Group>
                    </div>

                    <Space className="w-full justify-end">
                      {strategy === 'replace-all' ? (
                        <Popconfirm
                          title="Replace all existing notes and groups?"
                          description="All current notes, groups, and attachments will be replaced by this backup."
                          okText="Replace all"
                          okButtonProps={{ danger: true }}
                          onConfirm={handleRunImport}
                        >
                          <Button type="primary" danger loading={importing}>
                            ⚠️ Replace All &amp; Import
                          </Button>
                        </Popconfirm>
                      ) : (
                        <Button type="primary" loading={importing} onClick={handleRunImport}>
                          ✅ Import Backup
                        </Button>
                      )}
                    </Space>
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />
    </Modal>
  );
};
