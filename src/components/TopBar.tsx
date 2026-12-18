import React from 'react';
import { Button, Input, Tooltip } from 'antd';
import type { ThemeMode } from '../types/models';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  showSearchBar?: boolean;
  onNewNote: () => void;
  onOpenImportExport: () => void;
  onOpenSmartTriage: () => void;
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
  onOpenImportExport,
  onOpenSmartTriage,
  onOpenSettings,
  onOpenPopupPreview,
  themeMode,
  onToggleDarkMode,
  isDark,
  bgContainer,
  borderColor,
}) => {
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

        <Button
          type="primary"
          onClick={onNewNote}
          className="whitespace-nowrap shrink-0 sm:order-3"
          aria-label="Create new note (Ctrl+N)"
        >
          ➕ New Note
        </Button>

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
        <Tooltip title="Sort, score & categorize notes with Gemini Decision 2">
          <Button size="middle" onClick={onOpenSmartTriage} className="whitespace-nowrap">
            🎯 Smart Triage
          </Button>
        </Tooltip>

        <Tooltip title="Export or import StickyDiary JSON backup">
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

        <Tooltip title={isDark ? 'Switch to Light theme' : `Switch to Pure Dark theme (current: ${themeMode})`}>
          <Button
            onClick={onToggleDarkMode}
            aria-label="Toggle light and dark theme"
          >
            {isDark ? '☀️' : '🌙'}
          </Button>
        </Tooltip>

        <Tooltip title="Settings, Themes, Fonts & Startup">
          <Button onClick={onOpenSettings} aria-label="Open Settings">
            ⚙️ Settings
          </Button>
        </Tooltip>
      </div>
    </header>
  );
};
