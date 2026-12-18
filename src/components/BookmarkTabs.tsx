import React, { useMemo } from 'react';
import { Button, Tabs } from 'antd';
import type { Group } from '../types/models';

interface BookmarkTabsProps {
  activeTab: string;
  onChangeTab: (tabKey: string) => void;
  groups: Group[];
  counts: Record<string, number>;
  onOpenGroupManager: () => void;
  bgContainer: string;
  borderColor: string;
}

export const BookmarkTabs: React.FC<BookmarkTabsProps> = ({
  activeTab,
  onChangeTab,
  groups,
  counts,
  onOpenGroupManager,
  bgContainer,
  borderColor,
}) => {
  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeTab),
    [groups, activeTab],
  );

  const items = useMemo(() => {
    const fixedBefore = [
      {
        key: 'all',
        label: (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true">🗂️</span>
            <span>All</span>
            <span className="text-xs opacity-65 tabular-nums">{counts.all ?? 0}</span>
          </span>
        ),
      },
      {
        key: 'inbox',
        label: (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true">📥</span>
            <span>Inbox</span>
            <span className="text-xs opacity-65 tabular-nums">{counts.inbox ?? 0}</span>
          </span>
        ),
      },
    ];

    const groupTabs = groups.map((group) => {
      const isSelected = activeTab === group.id;
      return {
        key: group.id,
        label: (
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap px-1.5 py-0.5 rounded transition-colors"
            style={{
              borderBottom: isSelected ? `2px solid ${group.color}` : '2px solid transparent',
              backgroundColor: isSelected ? `${group.color}18` : 'transparent',
              color: isSelected ? group.color : undefined,
              fontWeight: isSelected ? 600 : 500,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                display: 'inline-block',
                width: 10,
                height: 12,
                backgroundColor: group.color,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)',
              }}
            />
            <span>{group.name}</span>
            <span className="text-xs opacity-70 tabular-nums">{counts[group.id] ?? 0}</span>
          </span>
        ),
      };
    });

    const fixedAfter = [
      {
        key: 'read-later',
        label: (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true">📖</span>
            <span>Read Later</span>
            <span className="text-xs opacity-65 tabular-nums">{counts['read-later'] ?? 0}</span>
          </span>
        ),
      },
      {
        key: 'clips',
        label: (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true">✂️</span>
            <span>Clips</span>
            <span className="text-xs opacity-65 tabular-nums">{counts.clips ?? 0}</span>
          </span>
        ),
      },
      {
        key: 'archive',
        label: (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true">🗄️</span>
            <span>Archive</span>
            <span className="text-xs opacity-65 tabular-nums">{counts.archive ?? 0}</span>
          </span>
        ),
      },
      {
        key: 'bin',
        label: (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true">🗑️</span>
            <span>Bin</span>
            <span className="text-xs opacity-65 tabular-nums">{counts.bin ?? 0}</span>
          </span>
        ),
      },
    ];

    return [...fixedBefore, ...groupTabs, ...fixedAfter];
  }, [groups, counts, activeTab]);

  return (
    <div
      className="w-full px-4 md:px-6 border-b"
      style={{
        backgroundColor: bgContainer,
        borderColor,
      }}
    >
      <Tabs
        activeKey={activeTab}
        onChange={onChangeTab}
        items={items}
        size="middle"
        indicator={activeGroup ? { size: 0 } : undefined}
        tabBarStyle={{
          marginBottom: 0,
          borderBottom: 'none',
        }}
        tabBarExtraContent={
          <Button size="small" onClick={onOpenGroupManager} className="whitespace-nowrap ml-2">
            🔖 Groups
          </Button>
        }
      />
    </div>
  );
};
