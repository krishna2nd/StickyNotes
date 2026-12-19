import React from 'react';
import { Button, DatePicker, Segmented, Select, Space, Switch } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useStickyTheme } from '../state/ThemeContext';
import type { ImportanceLevel, SortOption } from '../types/models';
import { getTagBadgeStyle } from '../utils/color';

const { RangePicker } = DatePicker;

interface FilterBarProps {
  activeTab: string;
  importanceLevels: ImportanceLevel[];
  importanceFilter: string | null;
  onImportanceFilterChange: (id: string | null) => void;
  availableTags: string[];
  tagColors?: Record<string, string>;
  tagFilter: string | null;
  onTagFilterChange: (tag: string | null) => void;
  dateRange: [number, number] | null;
  onDateRangeChange: (range: [number, number] | null) => void;
  sortBy: SortOption;
  onSortByChange: (sort: SortOption) => void;
  diaryView: boolean;
  onDiaryViewChange: (checked: boolean) => void;
  handwritingNotes: boolean;
  onHandwritingChange: (checked: boolean) => void;
  readLaterFilter: 'all' | 'unread' | 'read' | 'favourite';
  onReadLaterFilterChange: (f: 'all' | 'unread' | 'read' | 'favourite') => void;
  quickFilter: 'all' | 'pinned' | 'favourite' | 'reminders';
  onQuickFilterChange: (f: 'all' | 'pinned' | 'favourite' | 'reminders') => void;
  diaryStreak: number;
  selectedNoteIds: string[];
  selectionMode: boolean;
  onToggleSelectionMode: () => void;
  onClearSelection: () => void;
  onExportSelected: () => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  activeTab,
  importanceLevels,
  importanceFilter,
  onImportanceFilterChange,
  availableTags,
  tagColors,
  tagFilter,
  onTagFilterChange,
  dateRange,
  onDateRangeChange,
  sortBy,
  onSortByChange,
  diaryView,
  onDiaryViewChange,
  handwritingNotes,
  onHandwritingChange,
  readLaterFilter,
  onReadLaterFilterChange,
  quickFilter,
  onQuickFilterChange,
  diaryStreak,
  selectedNoteIds,
  selectionMode,
  onToggleSelectionMode,
  onClearSelection,
  onExportSelected,
  hasActiveFilters,
  onResetFilters,
}) => {
  const { resolved } = useStickyTheme();
  const pickerValue: [Dayjs, Dayjs] | null = dateRange
    ? [dayjs(dateRange[0]), dayjs(dateRange[1])]
    : null;

  return (
    <div className="w-full px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <Space size="small" wrap>
        <Select
          allowClear
          placeholder="Importance"
          value={importanceFilter ?? undefined}
          onChange={(val) => onImportanceFilterChange(val ?? null)}
          style={{ minWidth: 140 }}
          options={importanceLevels.map((lvl) => ({
            value: lvl.id,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <span>{lvl.glyph}</span>
                <span>{lvl.label}</span>
              </span>
            ),
          }))}
          aria-label="Filter by importance"
        />

        <Select
          allowClear
          showSearch
          placeholder="# Tag"
          value={tagFilter ?? undefined}
          onChange={(val) => onTagFilterChange(val ?? null)}
          style={{ minWidth: 150 }}
          options={availableTags.map((t) => {
            const customHex = tagColors?.[t];
            const badge = getTagBadgeStyle(t, tagColors, resolved.isDark);
            return {
              value: t,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {customHex && (
                    <span
                      aria-hidden="true"
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '9999px',
                        backgroundColor: customHex,
                        display: 'inline-block',
                      }}
                    />
                  )}
                  <span
                    className={badge ? 'px-1.5 py-0.2 rounded border text-xs' : undefined}
                    style={badge ?? undefined}
                  >
                    #{t}
                  </span>
                </span>
              ),
            };
          })}
          aria-label="Filter by tag"
        />

        <RangePicker
          value={pickerValue}
          onChange={(dates) => {
            if (!dates || !dates[0] || !dates[1]) {
              onDateRangeChange(null);
            } else {
              onDateRangeChange([
                dates[0].startOf('day').valueOf(),
                dates[1].endOf('day').valueOf(),
              ]);
            }
          }}
          allowClear
        />

        <Select
          value={sortBy}
          onChange={(val) => onSortByChange(val)}
          style={{ minWidth: 155 }}
          options={[
            { value: 'updatedAt', label: '↕ Last edited' },
            { value: 'createdAt', label: '🕒 Created date' },
            { value: 'importance', label: '🔴 Importance' },
            { value: 'manual', label: '✋ Custom drag order' },
          ]}
          aria-label="Sort notes"
        />

        <Segmented
          size="small"
          value={quickFilter}
          onChange={(val) =>
            onQuickFilterChange(val as 'all' | 'pinned' | 'favourite' | 'reminders')
          }
          options={[
            { label: 'All', value: 'all' },
            { label: '📌 Pinned', value: 'pinned' },
            { label: '⭐ Starred', value: 'favourite' },
            { label: '⏰ Reminders', value: 'reminders' },
          ]}
        />

        {activeTab === 'read-later' && (
          <Segmented
            value={readLaterFilter}
            onChange={(val) =>
              onReadLaterFilterChange(val as 'all' | 'unread' | 'read' | 'favourite')
            }
            options={[
              { label: 'All', value: 'all' },
              { label: 'Unread', value: 'unread' },
              { label: 'Read', value: 'read' },
              { label: '⭐ Favourites', value: 'favourite' },
            ]}
          />
        )}

        {hasActiveFilters && (
          <Button size="small" onClick={onResetFilters}>
            Reset filters
          </Button>
        )}
      </Space>

      <Space size="middle" wrap>
        {diaryStreak > 0 && (
          <span
            className="text-xs font-medium px-2 py-0.5 rounded border border-amber-500/35 bg-amber-500/10 tabular-nums whitespace-nowrap"
            title="Consecutive days with diary or note activity"
          >
            🔥 {diaryStreak}d streak
          </span>
        )}

        <div className="flex items-center gap-2">
          <Switch
            size="small"
            checked={diaryView}
            onChange={onDiaryViewChange}
            aria-label="Toggle Diary timeline view"
          />
          <span className="text-sm whitespace-nowrap">📅 Diary view</span>
        </div>

        <div className="flex items-center gap-2">
          <Switch
            size="small"
            checked={handwritingNotes}
            onChange={onHandwritingChange}
            aria-label="Toggle handwriting font on notes"
          />
          <span className="text-sm whitespace-nowrap">✍️ Handwriting</span>
        </div>

        <Button
          size="small"
          type={selectionMode ? 'primary' : 'default'}
          onClick={onToggleSelectionMode}
        >
          {selectionMode ? `☑️ Selecting (${selectedNoteIds.length})` : '☑️ Select'}
        </Button>

        {selectionMode && selectedNoteIds.length > 0 && (
          <Space size="small">
            <Button size="small" type="primary" onClick={onExportSelected}>
              📤 Export ({selectedNoteIds.length})
            </Button>
            <Button size="small" onClick={onClearSelection}>
              Clear
            </Button>
          </Space>
        )}
      </Space>
    </div>
  );
};

