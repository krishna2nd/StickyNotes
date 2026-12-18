import React from 'react';
import { Button, Dropdown, Input, Space, Tooltip } from 'antd';
import type { ThemeMode } from '../types/models';
import { NOTE_TEMPLATES, type NoteTemplate } from '../utils/templates';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  showSearchBar?: boolean;
  onNewNote: () => void;
  onCreateFromTemplate: (template: NoteTemplate) => void;
  onOpenTodayDiary: () => void;
  onOpenCommandPalette: () => void;
  onOpenImportExport: () => void;
  onOpenSmartTriage: () => void;
  onToggleFocusMode: () => void;
  onOpenSettings: () => void;
  onOpenPopupPreview?: () => void;
  themeMode: ThemeMode;
  onToggleDarkMode: () => void;
  isDark: boolean;
  bgContainer: string;
  borderColor: string;
}

export const TopBar: React.FC<TopBarProps> = ({
  searchQuery,
  onSearchChange,
  showSearchBar = true,
  onNewNote,
  onCreateFromTemplate,
  onOpenTodayDiary,
  onOpenCommandPalette,
  onOpenImportExport,
  onOpenSmartTriage,
  onToggleFocusMode,
  onOpenSettings,
  onOpenPopupPreview,
  themeMode,
  onToggleDarkMode,
  isDark,
  bgContainer,
  borderColor,
}) => {
  const templateMenuItems = NOTE_TEMPLATES.map((tpl) => ({
    key: tpl.id,
    label: (
      <div className="flex flex-col py-0.5">
        <span className="font-medium text-sm">
          {tpl.icon} {tpl.label}
        </span>
        <span className="text-xs opacity-65">{tpl.description}</span>
      </div>
    ),
    onClick: () => onCreateFromTemplate(tpl),
  }));

  return (
    <header
      className="sticky top-0 z-30 w-full px-3 sm:px-4 md:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 sm:gap-3"
      style={{
        backgroundColor: bgContainer,
        borderColor,
      }}
    >
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 flex-1 min-w-0">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <span className="text-xl" aria-hidden="true">📌</span>
          <span className="text-lg font-bold tracking-tight">StickyDiary</span>
        </div>

        <Space.Compact className="shrink-0 sm:order-3">
          <Button
            type="primary"
            onClick={onNewNote}
            className="whitespace-nowrap"
            aria-label="Create new note (Ctrl+N)"
          >
            ➕ New Note
          </Button>
          <Dropdown menu={{ items: templateMenuItems }} trigger={['click']}>
            <Button type="primary" aria-label="Create note from template">
              ▾
            </Button>
          </Dropdown>
        </Space.Compact>

        {showSearchBar && (
          <Input
            allowClear
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title, text, tags, URL..."
            prefix={<span aria-hidden="true" className="opacity-65">🔍</span>}
            className="w-full sm:flex-1 sm:max-w-md sm:order-2 min-w-[160px]"
            aria-label="Search notes"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
        <Tooltip title="Open or create Today's Daily Diary entry">
          <Button size="middle" onClick={onOpenTodayDiary} className="whitespace-nowrap">
            📅 Today
          </Button>
        </Tooltip>

        <Tooltip title="Quick Command Palette (Ctrl/Cmd + K)">
          <Button
            size="middle"
            onClick={onOpenCommandPalette}
            className="whitespace-nowrap"
            aria-label="Open command palette (Ctrl+K)"
          >
            ⚡ ⌘K
          </Button>
        </Tooltip>

        <Tooltip title="Sort, score & categorize notes with Gemini Decision 2">
          <Button size="middle" onClick={onOpenSmartTriage} className="whitespace-nowrap">
            🎯 Smart Triage
          </Button>
        </Tooltip>

        <Tooltip title="Export or import StickyDiary zipped/JSON backup">
          <Button size="middle" onClick={onOpenImportExport} className="whitespace-nowrap">
            📤 Backup
          </Button>
        </Tooltip>

        {onOpenPopupPreview && (
          <Tooltip title="Preview the 360px browser extension toolbar popup">
            <Button size="middle" onClick={onOpenPopupPreview} className="whitespace-nowrap">
              ✂️ Popup
            </Button>
          </Tooltip>
        )}

        <Tooltip title="Toggle Focus Mode (hide workspace bars)">
          <Button
            onClick={onToggleFocusMode}
            aria-label="Toggle Focus Mode"
          >
            🧘
          </Button>
        </Tooltip>

        <Tooltip title={isDark ? 'Switch to Light theme' : `Switch to Pure Dark theme (current: ${themeMode})`}>
          <Button
            onClick={onToggleDarkMode}
            aria-label="Toggle light and dark theme"
          >
            {isDark ? '☀️' : '🌙'}
          </Button>
        </Tooltip>

        <Tooltip title="Settings, Google Drive Backup, Themes & Bars">
          <Button onClick={onOpenSettings} aria-label="Open Settings">
            ⚙️ Settings
          </Button>
        </Tooltip>
      </div>
    </header>
  );
};

