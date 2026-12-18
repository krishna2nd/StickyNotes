import React, { useState } from 'react';
import { Button, ColorPicker, Input, Modal, Popconfirm, Space, message } from 'antd';
import { GroupsRepo } from '../db/repositories';
import type { Group } from '../types/models';

interface GroupManagerModalProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  counts: Record<string, number>;
  isDark: boolean;
}

export const GroupManagerModal: React.FC<GroupManagerModalProps> = ({
  open,
  onClose,
  groups,
  counts,
  isDark,
}) => {
  const [msgApi, contextHolder] = message.useMessage();
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#722ed1');
  const [deletingGroup, setDeletingGroup] = useState<Group | null>(null);

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      msgApi.warning('Please enter a group name.');
      return;
    }
    await GroupsRepo.create(trimmed, newColor);
    setNewName('');
    msgApi.success(`Group "${trimmed}" created.`);
  };

  const handleMoveOrder = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= groups.length) return;
    const next = [...groups];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    await GroupsRepo.reorder(next.map((g) => g.id));
  };

  return (
    <>
      <Modal
        open={open}
        onCancel={onClose}
        footer={
          <Button type="primary" onClick={onClose}>
            Done
          </Button>
        }
        title="🔖 Manage Bookmark Groups"
        width={560}
      >
        {contextHolder}
        <div className="space-y-4">
          <div
            className="p-3 rounded-lg border space-y-2"
            style={{ borderColor: isDark ? '#232632' : '#e5e7eb' }}
          >
            <div className="text-xs font-semibold opacity-80">Create New Coloured Bookmark</div>
            <div className="flex items-center gap-2">
              <ColorPicker
                value={newColor}
                onChange={(c) => setNewColor(c.toHexString())}
                showText={false}
              />
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onPressEnter={handleCreate}
                placeholder="e.g. Work, Trading, Research..."
                aria-label="New group name"
              />
              <Button type="primary" onClick={handleCreate}>
                ➕ Create
              </Button>
            </div>
          </div>

          <div className="space-y-2 max-h-[340px] overflow-y-auto mac-scroll">
            {groups.length === 0 ? (
              <div className="text-sm opacity-70 py-4 text-center">
                No custom groups yet. Create one above to add a coloured bookmark tab.
              </div>
            ) : (
              groups.map((group, idx) => (
                <div
                  key={group.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border"
                  style={{ borderColor: isDark ? '#232632' : '#e5e7eb' }}
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <ColorPicker
                      value={group.color}
                      onChange={(c) => void GroupsRepo.update(group.id, { color: c.toHexString() })}
                    />
                    <Input
                      value={group.name}
                      onChange={(e) => void GroupsRepo.update(group.id, { name: e.target.value })}
                      className="flex-1"
                      aria-label={`Rename group ${group.name}`}
                    />
                    <span className="text-xs opacity-65 tabular-nums shrink-0">
                      {counts[group.id] ?? 0} notes
                    </span>
                  </div>

                  <Space size="small">
                    <Button
                      size="small"
                      disabled={idx === 0}
                      onClick={() => void handleMoveOrder(idx, -1)}
                      aria-label={`Move ${group.name} up`}
                    >
                      ↑
                    </Button>
                    <Button
                      size="small"
                      disabled={idx === groups.length - 1}
                      onClick={() => void handleMoveOrder(idx, 1)}
                      aria-label={`Move ${group.name} down`}
                    >
                      ↓
                    </Button>
                    <Button
                      size="small"
                      danger
                      onClick={() => setDeletingGroup(group)}
                      aria-label={`Delete group ${group.name}`}
                    >
                      🗑️
                    </Button>
                  </Space>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deletingGroup)}
        onCancel={() => setDeletingGroup(null)}
        footer={null}
        title={`Delete "${deletingGroup?.name}"?`}
      >
        {deletingGroup && (
          <div className="space-y-4">
            <p className="text-sm m-0">
              This group currently has{' '}
              <strong className="tabular-nums">{counts[deletingGroup.id] ?? 0}</strong> active
              notes. What should happen to the notes inside it?
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setDeletingGroup(null)}>Cancel</Button>
              <Button
                type="primary"
                onClick={async () => {
                  await GroupsRepo.remove(deletingGroup.id, 'move-to-inbox');
                  msgApi.success(`Moved notes to Inbox and deleted "${deletingGroup.name}".`);
                  setDeletingGroup(null);
                }}
              >
                📥 Move notes to Inbox
              </Button>
              <Popconfirm
                title="Permanently delete all notes in this group?"
                okText="Delete all"
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  await GroupsRepo.remove(deletingGroup.id, 'delete-notes');
                  msgApi.success(`Deleted "${deletingGroup.name}" and its notes.`);
                  setDeletingGroup(null);
                }}
              >
                <Button danger>🗑️ Delete group &amp; notes</Button>
              </Popconfirm>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};
