import React, { useState } from 'react';
import {
  Alert,
  Button,
  ColorPicker,
  Divider,
  Drawer,
  Input,
  Popconfirm,
  Radio,
  Select,
  Slider,
  Switch,
  message,
} from 'antd';
import { db } from '../db/database';
import { ImportanceRepo, SettingsRepo } from '../db/repositories';
import {
  GCP_PROJECT_ID,
  connectGoogleDrive,
  deleteDriveBackupFile,
  disconnectGoogleDrive,
  downloadDriveBackupZip,
  findDriveBackupFile,
  getAccessToken,
  getExtensionRedirectUri,
  runGoogleDriveBackup,
} from '../services/googleDriveBackup';
import { useStickyTheme } from '../state/ThemeContext';
import type { AppFontFamily, CustomTheme, Group, ImportanceLevel, ThemeMode } from '../types/models';
import { getDashboardUrl, isExtensionContext, syncStartupSettingsToExtensionStorage } from '../utils/chromeApi';
import { PRIORITY_COLOR_PRESETS, TAG_COLOR_PRESETS, getTagBadgeStyle } from '../utils/color';
import { importStickyDiaryBackup, parseZipOrJsonBackup } from '../utils/exportImport';
import { GoogleSignInButton } from './GoogleSignInButton';

const DEFAULT_PRIORITY_IDS = new Set(['critical', 'high', 'medium', 'low', 'info', 'none']);

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  importanceLevels: ImportanceLevel[];
  allTags: string[];
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  groups,
  importanceLevels,
  allTags,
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
  const [newPriorityLabel, setNewPriorityLabel] = useState('');
  const [newPriorityGlyph, setNewPriorityGlyph] = useState('🟣');
  const [newPriorityColor, setNewPriorityColor] = useState('#722ed1');
  const [newTagColorName, setNewTagColorName] = useState('');
  const [newTagColorHex, setNewTagColorHex] = useState('#1677ff');
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const dashboardUrl = getDashboardUrl();
  const extensionRedirectUri = getExtensionRedirectUri();

  const updateSettings = async (patch: Parameters<typeof SettingsRepo.update>[0]) => {
    const updated = await SettingsRepo.update(patch);
    await syncStartupSettingsToExtensionStorage(updated);
  };

  const ensureDriveToken = async (): Promise<string> => {
    const existing = getAccessToken();
    if (existing) return existing;
    const res = await connectGoogleDrive(settings.googleDriveCustomClientId);
    return res.accessToken;
  };

  const handleConnectDrive = async () => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const { user, accessToken } = await connectGoogleDrive(settings.googleDriveCustomClientId);
      const uploaded = await runGoogleDriveBackup(db, { ...settings, googleDriveConnected: true }, accessToken);
      msgApi.success(
        `Connected ${user.email ?? 'Google Drive'} and synced ${uploaded.name}.`,
      );
    } catch (err) {
      const messageText =
        err instanceof Error
          ? err.message
          : 'Could not connect Google Drive. Please allow pop-ups and try again.';
      setDriveError(messageText);
      msgApi.error(messageText);
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDriveBackupNow = async () => {
    setDriveBusy(true);
    try {
      const token = await ensureDriveToken();
      const uploaded = await runGoogleDriveBackup(db, settings, token);
      msgApi.success(`Updated ${uploaded.name} on Google Drive (single file, no duplicates).`);
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Google Drive backup failed.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreFromDrive = async () => {
    setDriveBusy(true);
    try {
      const token = await ensureDriveToken();
      const file = await findDriveBackupFile(
        token,
        settings.googleDriveBackupFileName,
        settings.googleDriveBackupFileId,
      );
      if (!file) {
        msgApi.warning(`No "${settings.googleDriveBackupFileName}" backup found in Google Drive yet.`);
        return;
      }
      const blob = await downloadDriveBackupZip(token, file.id);
      const parsed = await parseZipOrJsonBackup(blob);
      if (!parsed.ok) {
        msgApi.error(parsed.error);
        return;
      }
      const outcome = await importStickyDiaryBackup(db, parsed.data, 'overwrite-newer');
      await updateSettings({ googleDriveBackupFileId: file.id });
      msgApi.success(
        `Restored from Google Drive: ${outcome.notesImported} notes and ${outcome.groupsImported} groups.`,
      );
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Failed to restore from Google Drive.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDeleteDriveBackup = async () => {
    setDriveBusy(true);
    try {
      const token = await ensureDriveToken();
      const file = await findDriveBackupFile(
        token,
        settings.googleDriveBackupFileName,
        settings.googleDriveBackupFileId,
      );
      if (!file) {
        await updateSettings({
          googleDriveBackupFileId: null,
          lastDriveBackupDate: null,
          lastDriveBackupAt: null,
        });
        msgApi.info('No remote backup file found in Google Drive.');
        return;
      }
      await deleteDriveBackupFile(token, file.id);
      msgApi.success(`Deleted ${file.name} from Google Drive.`);
    } catch (err) {
      msgApi.error(err instanceof Error ? err.message : 'Failed to delete remote Drive backup.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDisconnectDrive = async () => {
    setDriveBusy(true);
    try {
      await disconnectGoogleDrive();
      msgApi.info('Disconnected Google Drive.');
    } finally {
      setDriveBusy(false);
    }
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
        {/* Google Drive Daily Zipped Backup */}
        <section
          className="p-3.5 rounded-lg border space-y-3"
          style={{ borderColor: resolved.borderColor }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold m-0">☁️ Google Drive Daily Zipped Backup</h3>
            <span className="text-xs opacity-75">
              {settings.googleDriveConnected ? '✅ Connected' : 'Not connected'}
            </span>
          </div>

          <div className="text-xs opacity-80">
            Saves a single compressed archive (<code>{settings.googleDriveBackupFileName}</code>) to
            your Google Drive once per day when StickyDiary first becomes active, updating the same
            file in-place with zero duplicates.
          </div>

          {!settings.googleDriveConnected ? (
            <div className="pt-1 space-y-2.5">
              <GoogleSignInButton
                onClick={() => void handleConnectDrive()}
                loading={driveBusy}
                label="Connect Google Drive"
              />
              {driveError && (
                <Alert
                  type="warning"
                  showIcon
                  closable
                  onClose={() => setDriveError(null)}
                  title="Google Drive authorization did not complete"
                  description={
                    <div className="text-xs space-y-1">
                      <div>{driveError}</div>
                      {extensionRedirectUri && (
                        <div>
                          If Google showed <code>Error 400: redirect_uri_mismatch</code>, add the
                          Redirect URI below to <strong>Authorized redirect URIs</strong> in your
                          Google Cloud OAuth Client, then click Connect again.
                        </div>
                      )}
                    </div>
                  }
                />
              )}
              {extensionRedirectUri && (
                <div
                  className="text-xs space-y-2.5 p-3 rounded border"
                  style={{ borderColor: resolved.borderColor }}
                >
                  <div className="font-semibold">Extension OAuth Setup (Brave / Chrome MV3)</div>
                  <div className="opacity-85 space-y-1">
                    <div>
                      AI Studio&apos;s default client does not allow editing redirect URIs. To
                      connect inside the Brave extension:
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 m-0">
                      <li>
                        Open{' '}
                        <a
                          href={`https://console.cloud.google.com/apis/credentials/oauthclient?project=${encodeURIComponent(GCP_PROJECT_ID)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="underline font-medium"
                        >
                          Create OAuth Client ID
                        </a>{' '}
                        (select <strong>Application type: Web application</strong> — other types
                        hide the Redirect URI option).
                      </li>
                      <li>
                        Under <strong>Authorized redirect URIs</strong>, click{' '}
                        <strong>+ ADD URI</strong> and paste this exact URL:
                      </li>
                    </ol>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      size="small"
                      readOnly
                      value={extensionRedirectUri}
                      className="font-mono text-[11px]"
                      aria-label="Extension OAuth Redirect URI"
                    />
                    <Button
                      size="small"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(extensionRedirectUri);
                          msgApi.success('Redirect URI copied.');
                        } catch {
                          msgApi.info(extensionRedirectUri);
                        }
                      }}
                    >
                      📋 Copy
                    </Button>
                  </div>
                  <div className="space-y-1 pt-0.5">
                    <div className="opacity-85">
                      3. Click <strong>Create</strong>, then paste your new{' '}
                      <strong>Web OAuth Client ID</strong> below and click{' '}
                      <strong>Connect Google Drive</strong>:
                    </div>
                    <Input
                      size="small"
                      allowClear
                      value={settings.googleDriveCustomClientId ?? ''}
                      onChange={(e) =>
                        void updateSettings({
                          googleDriveCustomClientId: e.target.value.trim() || null,
                        })
                      }
                      placeholder="Paste Client ID (e.g. 123456-abc.apps.googleusercontent.com)"
                      className="font-mono text-xs"
                      aria-label="Custom Google OAuth Client ID"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs space-y-1 opacity-85">
                <div>
                  <strong>Account:</strong> {settings.googleDriveEmail || 'Google Account'}
                </div>
                <div>
                  <strong>Backup file:</strong> <code>{settings.googleDriveBackupFileName}</code>
                </div>
                <div>
                  <strong>Last synced:</strong>{' '}
                  {settings.lastDriveBackupAt
                    ? new Date(settings.lastDriveBackupAt).toLocaleString()
                    : 'Not backed up yet'}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm">🗓️ Auto-backup once daily on first activity</span>
                <Switch
                  checked={settings.googleDriveAutoDailyBackup}
                  onChange={(val) => void updateSettings({ googleDriveAutoDailyBackup: val })}
                  aria-label="Auto backup daily on first activity"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Popconfirm
                  title={`Update ${settings.googleDriveBackupFileName} on Google Drive?`}
                  description="Overwrites the single backup zip in Google Drive with your latest notes, Recycle Bin, groups, and settings."
                  okText="Sync Backup"
                  onConfirm={() => void handleDriveBackupNow()}
                >
                  <Button size="small" type="primary" loading={driveBusy}>
                    ☁️ Backup Now
                  </Button>
                </Popconfirm>

                <Popconfirm
                  title="Restore from Google Drive backup?"
                  description="Downloads stickydiary-backup.zip and merges newer notes, groups, and attachments into StickyDiary."
                  okText="Restore"
                  onConfirm={() => void handleRestoreFromDrive()}
                >
                  <Button size="small" loading={driveBusy}>
                    📥 Restore from Drive
                  </Button>
                </Popconfirm>

                <Popconfirm
                  title="Delete backup file from Google Drive?"
                  description={`Removes ${settings.googleDriveBackupFileName} from Google Drive. Your local StickyDiary notes will remain safe.`}
                  okText="Delete from Drive"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => void handleDeleteDriveBackup()}
                >
                  <Button size="small" danger loading={driveBusy}>
                    🗑️ Delete Remote Zip
                  </Button>
                </Popconfirm>

                <Button size="small" onClick={() => void handleDisconnectDrive()} disabled={driveBusy}>
                  Disconnect
                </Button>
              </div>
            </div>
          )}
        </section>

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
                { value: 'bin', label: '🗑️ Bin' },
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
                { value: 'bin', label: '🗑️ Bin' },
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
                  presets={[{ label: 'Priority Palette', colors: PRIORITY_COLOR_PRESETS }]}
                  onChange={(c) => void ImportanceRepo.updateLevel(lvl.id, { color: c.toHexString() })}
                />
                <Input
                  size="small"
                  value={lvl.label}
                  onChange={(e) => void ImportanceRepo.updateLevel(lvl.id, { label: e.target.value })}
                  aria-label={`Importance label for ${lvl.id}`}
                />
                {!DEFAULT_PRIORITY_IDS.has(lvl.id) && (
                  <Popconfirm
                    title={`Delete priority "${lvl.label}"?`}
                    okText="Delete"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => void ImportanceRepo.removeLevel(lvl.id)}
                  >
                    <Button size="small" type="text" danger aria-label={`Delete priority ${lvl.label}`}>
                      🗑️
                    </Button>
                  </Popconfirm>
                )}
              </div>
            ))}
          </div>

          <div
            className="p-2.5 rounded-lg border space-y-2"
            style={{ borderColor: resolved.borderColor }}
          >
            <div className="text-xs font-medium opacity-80">➕ Add Custom Priority Level</div>
            <div className="flex items-center gap-2">
              <Input
                size="small"
                value={newPriorityGlyph}
                onChange={(e) => setNewPriorityGlyph(e.target.value.slice(0, 4))}
                style={{ width: 48 }}
                aria-label="New priority emoji"
              />
              <ColorPicker
                value={newPriorityColor}
                presets={[{ label: 'Priority Palette', colors: PRIORITY_COLOR_PRESETS }]}
                onChange={(c) => setNewPriorityColor(c.toHexString())}
              />
              <Input
                size="small"
                placeholder="Priority name (e.g. Urgent)"
                value={newPriorityLabel}
                onChange={(e) => setNewPriorityLabel(e.target.value)}
                onPressEnter={async () => {
                  const trimmed = newPriorityLabel.trim();
                  if (!trimmed) return;
                  await ImportanceRepo.addLevel(trimmed, newPriorityColor, newPriorityGlyph || '●');
                  setNewPriorityLabel('');
                  msgApi.success(`Added priority "${trimmed}".`);
                }}
              />
              <Button
                size="small"
                type="primary"
                onClick={async () => {
                  const trimmed = newPriorityLabel.trim();
                  if (!trimmed) {
                    msgApi.warning('Enter a priority name.');
                    return;
                  }
                  await ImportanceRepo.addLevel(trimmed, newPriorityColor, newPriorityGlyph || '●');
                  setNewPriorityLabel('');
                  msgApi.success(`Added priority "${trimmed}".`);
                }}
              >
                Add
              </Button>
            </div>
          </div>
        </section>

        <Divider className="my-2" />

        {/* Custom Tag Colours */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold m-0"># Tag Colours</h3>
          <div className="text-xs opacity-75">
            Assign a custom colour to any tag. Coloured badges appear on sticky notes, the editor,
            and the tag filter dropdown.
          </div>

          {(() => {
            const mergedTags = Array.from(
              new Set([...allTags, ...Object.keys(settings.tagColors ?? {})]),
            ).sort();
            if (mergedTags.length === 0) {
              return (
                <div className="text-xs opacity-60 italic">
                  No tags yet. Add a tag to a note or define one below.
                </div>
              );
            }
            return (
              <div className="space-y-2">
                {mergedTags.map((tag) => {
                  const currentHex = settings.tagColors?.[tag];
                  const badge = getTagBadgeStyle(tag, settings.tagColors, resolved.isDark);
                  return (
                    <div key={tag} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ColorPicker
                          size="small"
                          value={currentHex ?? '#94a3b8'}
                          presets={[{ label: 'Tag Palette', colors: TAG_COLOR_PRESETS }]}
                          onChange={(c) => {
                            const nextColors = {
                              ...(settings.tagColors ?? {}),
                              [tag]: c.toHexString(),
                            };
                            void updateSettings({ tagColors: nextColors });
                          }}
                        />
                        <span
                          className={
                            badge
                              ? 'px-2 py-0.5 rounded border text-xs font-medium truncate'
                              : 'text-xs truncate'
                          }
                          style={badge ?? undefined}
                        >
                          #{tag}
                        </span>
                        {!currentHex && (
                          <span className="text-[11px] opacity-45">(default)</span>
                        )}
                      </div>
                      {currentHex && (
                        <Button
                          size="small"
                          type="text"
                          onClick={() => {
                            const nextColors = { ...(settings.tagColors ?? {}) };
                            delete nextColors[tag];
                            void updateSettings({ tagColors: nextColors });
                          }}
                        >
                          Reset
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          <div className="flex items-center gap-2 pt-1">
            <ColorPicker
              size="small"
              value={newTagColorHex}
              presets={[{ label: 'Tag Palette', colors: TAG_COLOR_PRESETS }]}
              onChange={(c) => setNewTagColorHex(c.toHexString())}
            />
            <Input
              size="small"
              placeholder="Pre-colour a tag (e.g. work)"
              value={newTagColorName}
              onChange={(e) => setNewTagColorName(e.target.value)}
              onPressEnter={async () => {
                const tag = newTagColorName.trim().replace(/^#/, '');
                if (!tag) return;
                await updateSettings({
                  tagColors: { ...(settings.tagColors ?? {}), [tag]: newTagColorHex },
                });
                setNewTagColorName('');
                msgApi.success(`Saved colour for #${tag}.`);
              }}
            />
            <Button
              size="small"
              onClick={async () => {
                const tag = newTagColorName.trim().replace(/^#/, '');
                if (!tag) return;
                await updateSettings({
                  tagColors: { ...(settings.tagColors ?? {}), [tag]: newTagColorHex },
                });
                setNewTagColorName('');
                msgApi.success(`Saved colour for #${tag}.`);
              }}
            >
              Save Tag
            </Button>
          </div>
        </section>
      </div>
    </Drawer>
  );
};
