import React, { useState } from 'react';
import {
  Alert,
  Button,
  ColorPicker,
  Divider,
  Drawer,
  Input,
  Radio,
  Select,
  Slider,
  Space,
  Switch,
  message,
} from 'antd';
import { ImportanceRepo, SettingsRepo } from '../db/repositories';
import { useStickyTheme } from '../state/ThemeContext';
import type { AppFontFamily, CustomTheme, Group, ImportanceLevel, ThemeMode } from '../types/models';
import { getDashboardUrl, isExtensionContext, syncStartupSettingsToExtensionStorage } from '../utils/chromeApi';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  importanceLevels: ImportanceLevel[];
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  groups,
  importanceLevels,
  activeTab,
  onSelectTab,
}) => {
  const { settings, resolved } = useStickyTheme();
  const [msgApi, contextHolder] = message.useMessage();

  const [newThemeName, setNewThemeName] = useState('Midnight Carbon');
  const [newThemeDark, setNewThemeDark] = useState(true);
  const [newBgBase, setNewBgBase] = useState('#050507');
  const [newBgContainer, setNewBgContainer] = useState('#0d0f14');
  const [newBgElevated, setNewBgElevated] = useState('#171a23');
  const [newPrimary, setNewPrimary] = useState('#1677ff');
  const [newText, setNewText] = useState('#edf0f5');
  const [newBorder, setNewBorder] = useState('#242938');
  const [newNoteTint, setNewNoteTint] = useState(0.22);

  const dashboardUrl = getDashboardUrl();

  const updateSettings = async (patch: Parameters<typeof SettingsRepo.update>[0]) => {
    const updated = await SettingsRepo.update(patch);
    await syncStartupSettingsToExtensionStorage(updated);
  };

  const handleCopyDashboardUrl = async () => {
    try {
      await navigator.clipboard.writeText(dashboardUrl);
      msgApi.success('Dashboard URL copied to clipboard.');
    } catch {
      msgApi.info(dashboardUrl);
    }
  };

  const handleCreateCustomTheme = async () => {
    const trimmed = newThemeName.trim();
    if (!trimmed) {
      msgApi.warning('Enter a name for your custom theme.');
      return;
    }
    const created: CustomTheme = {
      id: `theme-${Date.now()}`,
      name: trimmed,
      isDark: newThemeDark,
      bgBase: newBgBase,
      bgContainer: newBgContainer,
      bgElevated: newBgElevated,
      colorPrimary: newPrimary,
      colorText: newText,
      borderColor: newBorder,
      noteTintStrength: newNoteTint,
    };
    await updateSettings({
      customThemes: [...settings.customThemes, created],
      themeMode: 'custom',
      activeCustomThemeId: created.id,
    });
    msgApi.success(`Saved and activated theme "${trimmed}".`);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={typeof window !== 'undefined' && window.innerWidth < 768 ? '100vw' : 540}
      title="⚙️ StickyDiary Settings"
    >
      {contextHolder}
      <div className="space-y-6 pb-8">
        {/* Startup & New Tab Behaviour */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold m-0">🏠 Startup &amp; New Tab Behaviour</h3>

          <div className="flex items-center justify-between">
            <span className="text-sm">🏠 Open StickyDiary when the browser starts</span>
            <Switch
              checked={settings.openOnStartup}
              onChange={(val) => void updateSettings({ openOnStartup: val })}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">➕ Use StickyDiary as the New Tab page</span>
            <Switch
              checked={settings.useAsNewTab}
              onChange={(val) => void updateSettings({ useAsNewTab: val })}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">📌 Open as a pinned tab</span>
            <Switch
              checked={settings.openAsPinnedTab}
              onChange={(val) => void updateSettings({ openAsPinnedTab: val })}
            />
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium opacity-80">🗂️ Default group tab on open</div>
            <Select
              className="w-full"
              value={settings.defaultTab}
              onChange={(val) => {
                void updateSettings({ defaultTab: val });
                if (val !== 'last-used') {
                  onSelectTab(val);
                }
              }}
              aria-label="Default group tab on open"
              options={[
                { value: 'last-used', label: 'Last used tab' },
                { value: 'all', label: '🗂️ All' },
                { value: 'inbox', label: '📥 Inbox' },
                { value: 'read-later', label: '📖 Read Later' },
                { value: 'clips', label: '✂️ Clips' },
                ...groups.map((g) => ({ value: g.id, label: `🔖 ${g.name}` })),
              ]}
            />
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium opacity-80">📍 Currently displayed tab</div>
            <Select
              className="w-full"
              value={activeTab}
              onChange={(val) => onSelectTab(val)}
              aria-label="Currently displayed tab"
              options={[
                { value: 'all', label: '🗂️ All' },
                { value: 'inbox', label: '📥 Inbox' },
                ...groups.map((g) => ({ value: g.id, label: `🔖 ${g.name}` })),
                { value: 'read-later', label: '📖 Read Later' },
                { value: 'clips', label: '✂️ Clips' },
                { value: 'archive', label: '🗄️ Archive' },
              ]}
            />
          </div>

          <Divider className="my-2" />

          <h3 className="text-sm font-semibold m-0">🎛️ Workspace Bars Visibility</h3>

          <div className="flex items-center justify-between">
            <span className="text-sm">🔍 Show search bar</span>
            <Switch
              checked={settings.showSearchBar ?? true}
              onChange={(val) => void updateSettings({ showSearchBar: val })}
              aria-label="Show search bar"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">🧭 Show top header bar</span>
            <Switch
              checked={settings.showTopBar ?? true}
              onChange={(val) => void updateSettings({ showTopBar: val })}
              aria-label="Show top header bar"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">🔖 Show bookmark tabs bar</span>
            <Switch
              checked={settings.showTabsBar ?? true}
              onChange={(val) => void updateSettings({ showTabsBar: val })}
              aria-label="Show bookmark tabs bar"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm">🎛️ Show filter &amp; sort bar</span>
            <Switch
              checked={settings.showFilterBar ?? true}
              onChange={(val) => void updateSettings({ showFilterBar: val })}
              aria-label="Show filter and sort bar"
            />
          </div>

          {!isExtensionContext() && (
            <div className="pt-1">
              <Button
                type="default"
                block
                href="/stickydiary-extension.zip"
                download="stickydiary-extension.zip"
              >
                📦 Download Brave Extension (.zip)
              </Button>
            </div>
          )}

          <Alert
            type="info"
            title="Brave Home Button Setup"
            description={
              <div className="space-y-2 text-xs">
                <div>
                  To make StickyDiary open from Brave&apos;s Home button: go to{' '}
                  <code>brave://settings/appearance</code> → turn on &quot;Show home button&quot; →
                  select &quot;Enter custom web address&quot; → paste this dashboard URL:
                </div>
                <div className="flex items-center gap-2">
                  <Input size="small" readOnly value={dashboardUrl} className="font-mono text-xs" />
                  <Button size="small" type="primary" onClick={handleCopyDashboardUrl}>
                    📋 Copy dashboard URL
                  </Button>
                </div>
              </div>
            }
          />
        </section>

        <Divider className="my-2" />

        {/* Theme Selection & Custom Theme Studio */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold m-0">🎨 Theme &amp; Pure Dark Mode</h3>

          <Radio.Group
            value={settings.themeMode}
            onChange={(e) => void updateSettings({ themeMode: e.target.value as ThemeMode })}
            className="flex flex-wrap gap-2"
          >
            <Radio.Button value="light">☀️ Light</Radio.Button>
            <Radio.Button value="pure-dark">🖤 Pure Dark</Radio.Button>
            <Radio.Button value="slate-dark">🌌 Slate Dark</Radio.Button>
            <Radio.Button value="custom">✨ Custom Theme</Radio.Button>
          </Radio.Group>

          {settings.themeMode === 'custom' && (
            <div className="space-y-2">
              <div className="text-xs font-medium opacity-80">Select Saved Custom Theme</div>
              <Select
                className="w-full"
                value={settings.activeCustomThemeId ?? settings.customThemes[0]?.id}
                onChange={(id) => void updateSettings({ activeCustomThemeId: id })}
                options={settings.customThemes.map((t) => ({
                  value: t.id,
                  label: `${t.isDark ? '🌙' : '☀️'} ${t.name}`,
                }))}
              />
            </div>
          )}

          <div
            className="p-3 rounded-lg border space-y-3"
            style={{ borderColor: resolved.borderColor }}
          >
            <div className="text-xs font-semibold">Create Custom Theme</div>
            <div className="flex items-center gap-2">
              <Input
                size="small"
                value={newThemeName}
                onChange={(e) => setNewThemeName(e.target.value)}
                placeholder="Theme name"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <Switch size="small" checked={newThemeDark} onChange={setNewThemeDark} />
                <span className="text-xs">Dark base</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between">
                <span>Background</span>
                <ColorPicker value={newBgBase} onChange={(c) => setNewBgBase(c.toHexString())} />
              </div>
              <div className="flex items-center justify-between">
                <span>Surface</span>
                <ColorPicker
                  value={newBgContainer}
                  onChange={(c) => setNewBgContainer(c.toHexString())}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Elevated</span>
                <ColorPicker
                  value={newBgElevated}
                  onChange={(c) => setNewBgElevated(c.toHexString())}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Accent</span>
                <ColorPicker value={newPrimary} onChange={(c) => setNewPrimary(c.toHexString())} />
              </div>
              <div className="flex items-center justify-between">
                <span>Text</span>
                <ColorPicker value={newText} onChange={(c) => setNewText(c.toHexString())} />
              </div>
              <div className="flex items-center justify-between">
                <span>Border</span>
                <ColorPicker value={newBorder} onChange={(c) => setNewBorder(c.toHexString())} />
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs opacity-80">
                Note Tint Intensity ({Math.round(newNoteTint * 100)}%)
              </div>
              <Slider
                min={0.1}
                max={0.95}
                step={0.05}
                value={newNoteTint}
                onChange={setNewNoteTint}
              />
            </div>

            <Button size="small" type="primary" onClick={handleCreateCustomTheme}>
              💾 Save &amp; Activate Custom Theme
            </Button>
          </div>
        </section>

        <Divider className="my-2" />

        {/* Typography */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold m-0">🔤 App Font &amp; Sizing</h3>

          <div className="space-y-1">
            <div className="text-xs font-medium opacity-80">Font Family</div>
            <Select
              className="w-full"
              value={settings.fontFamily}
              onChange={(val: AppFontFamily) => void updateSettings({ fontFamily: val })}
              options={[
                { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Clean Modern)' },
                { value: 'DM Sans', label: 'DM Sans (Compact Geometric)' },
                { value: 'Outfit', label: 'Outfit (Rounded Display)' },
                { value: 'Public Sans', label: 'Public Sans (Editorial Clarity)' },
                { value: 'JetBrains Mono', label: 'JetBrains Mono (Developer Monospace)' },
                { value: 'system-ui', label: 'System Default UI' },
              ]}
            />
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium opacity-80">
              Global Font Size: <strong className="tabular-nums">{settings.fontSize}px</strong>
            </div>
            <Slider
              min={12}
              max={18}
              step={1}
              value={settings.fontSize}
              onChange={(val) => void updateSettings({ fontSize: val })}
            />
          </div>
        </section>

        <Divider className="my-2" />

        {/* Editable Importance Levels */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold m-0">🏷️ Importance Levels &amp; Colours</h3>
          <div className="space-y-2">
            {importanceLevels.map((lvl) => (
              <div key={lvl.id} className="flex items-center gap-2">
                <span className="text-base">{lvl.glyph}</span>
                <ColorPicker
                  value={lvl.color}
                  onChange={(c) => void ImportanceRepo.updateLevel(lvl.id, { color: c.toHexString() })}
                />
                <Input
                  size="small"
                  value={lvl.label}
                  onChange={(e) => void ImportanceRepo.updateLevel(lvl.id, { label: e.target.value })}
                  aria-label={`Importance label for ${lvl.id}`}
                />
              </div>
            ))}
          </div>
        </section>
      </div>
    </Drawer>
  );
};
