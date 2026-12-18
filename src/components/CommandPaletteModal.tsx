import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Input, Modal, type InputRef } from 'antd';
import type { Group, Note } from '../types/models';
import { NOTE_TEMPLATES, type NoteTemplate } from '../utils/templates';

interface CommandItem {
  id: string;
  icon: string;
  label: string;
  hint?: string;
  section: string;
  onRun: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  notes: Note[];
  groups: Group[];
  isDark: boolean;
  barsHidden: boolean;
  onOpenTodayDiary: () => void;
  onCreateFromTemplate: (template: NoteTemplate) => void;
  onOpenNote: (note: Note) => void;
  onSelectTab: (tabKey: string) => void;
  onToggleFocusMode: () => void;
  onToggleDarkMode: () => void;
  onOpenSettings: () => void;
  onOpenBackup: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  notes,
  groups,
  isDark,
  barsHidden,
  onOpenTodayDiary,
  onCreateFromTemplate,
  onOpenNote,
  onSelectTab,
  onToggleFocusMode,
  onToggleDarkMode,
  onOpenSettings,
  onOpenBackup,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<InputRef>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: 'act-today-diary',
        icon: '📅',
        label: "Open Today's Daily Diary",
        hint: 'Create or jump to today',
        section: 'Quick Actions',
        onRun: onOpenTodayDiary,
      },
      ...NOTE_TEMPLATES.map((tpl) => ({
        id: `tpl-${tpl.id}`,
        icon: tpl.icon,
        label: `New ${tpl.label}`,
        hint: tpl.description,
        section: 'Templates',
        onRun: () => onCreateFromTemplate(tpl),
      })),
      {
        id: 'act-focus',
        icon: barsHidden ? '👁️' : '🧘',
        label: barsHidden ? 'Show All Workspace Bars' : 'Enter Focus / Zen Mode',
        hint: 'Toggle top, tabs & filter bars',
        section: 'Workspace',
        onRun: onToggleFocusMode,
      },
      {
        id: 'act-theme',
        icon: isDark ? '☀️' : '🌙',
        label: isDark ? 'Switch to Light Theme' : 'Switch to Pure Dark Theme',
        hint: 'Appearance',
        section: 'Workspace',
        onRun: onToggleDarkMode,
      },
      {
        id: 'act-backup',
        icon: '📤',
        label: 'Export / Import Backup (.zip or .json)',
        hint: 'Backup modal',
        section: 'Workspace',
        onRun: onOpenBackup,
      },
      {
        id: 'act-settings',
        icon: '⚙️',
        label: 'Open Settings & Google Drive Sync',
        hint: 'Settings',
        section: 'Workspace',
        onRun: onOpenSettings,
      },
    ];

    const tabs: CommandItem[] = [
      { id: 'tab-all', icon: '🗂️', label: 'Switch to All Notes', section: 'Tabs', onRun: () => onSelectTab('all') },
      { id: 'tab-inbox', icon: '📥', label: 'Switch to Inbox', section: 'Tabs', onRun: () => onSelectTab('inbox') },
      ...groups.map((g) => ({
        id: `tab-${g.id}`,
        icon: '🔖',
        label: `Switch to group: ${g.name}`,
        section: 'Tabs',
        onRun: () => onSelectTab(g.id),
      })),
      { id: 'tab-read', icon: '📖', label: 'Switch to Read Later', section: 'Tabs', onRun: () => onSelectTab('read-later') },
      { id: 'tab-clips', icon: '✂️', label: 'Switch to Web Clips', section: 'Tabs', onRun: () => onSelectTab('clips') },
      { id: 'tab-archive', icon: '🗄️', label: 'Switch to Archive', section: 'Tabs', onRun: () => onSelectTab('archive') },
      { id: 'tab-bin', icon: '🗑️', label: 'Switch to Recycle Bin', section: 'Tabs', onRun: () => onSelectTab('bin') },
    ];

    const activeNotes: CommandItem[] = notes
      .filter((n) => n.deletedAt == null)
      .slice(0, 60)
      .map((n) => ({
        id: `note-${n.id}`,
        icon: n.pinned ? '📌' : n.type === 'clip' ? '✂️' : n.type === 'link' ? '📖' : '📝',
        label: n.title || 'Untitled Note',
        hint: n.tags.length > 0 ? n.tags.map((t) => `#${t}`).join(' ') : undefined,
        section: 'Notes',
        onRun: () => onOpenNote(n),
      }));

    const combined = [...actions, ...tabs, ...activeNotes];
    const q = query.trim().toLowerCase();
    if (!q) return combined.slice(0, 14);
    return combined
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.hint && item.hint.toLowerCase().includes(q)) ||
          item.section.toLowerCase().includes(q),
      )
      .slice(0, 18);
  }, [
    notes,
    groups,
    query,
    isDark,
    barsHidden,
    onOpenTodayDiary,
    onCreateFromTemplate,
    onOpenNote,
    onSelectTab,
    onToggleFocusMode,
    onToggleDarkMode,
    onOpenSettings,
    onOpenBackup,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length === 0 ? 0 : (prev - 1 + items.length) % items.length));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].onRun();
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={560}
      title="⚡ Quick Command Palette (Ctrl/Cmd + K)"
      destroyOnHidden
    >
      <div className="space-y-3" onKeyDown={handleKeyDown}>
        <Input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Jump to a note, switch tab, or run an action..."
          prefix={<span aria-hidden="true">🔍</span>}
          allowClear
          aria-label="Command palette search"
        />

        <div className="max-h-[340px] overflow-y-auto mac-scroll space-y-1">
          {items.length === 0 ? (
            <div className="py-6 text-center text-sm opacity-65">No matching notes or commands.</div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.onRun();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full text-left px-3 py-2 rounded-md border-0 cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                    active
                      ? isDark
                        ? 'bg-blue-600/25 text-white'
                        : 'bg-blue-50 text-blue-950'
                      : 'bg-transparent text-inherit'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span aria-hidden="true">{item.icon}</span>
                    <span className="truncate font-medium text-sm">{item.label}</span>
                  </span>
                  <span className="text-xs opacity-60 shrink-0 truncate max-w-[180px]">
                    {item.hint || item.section}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
};
