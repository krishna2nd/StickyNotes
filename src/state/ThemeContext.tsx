import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { App as AntApp, ConfigProvider, theme } from 'antd';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { DEFAULT_SETTINGS } from '../db/seed';
import type { AppSettings, CustomTheme } from '../types/models';

export interface ResolvedThemeTokens {
  isDark: boolean;
  bgBase: string;
  bgContainer: string;
  bgElevated: string;
  colorPrimary: string;
  colorText: string;
  colorTextSecondary: string;
  borderColor: string;
  noteTintStrength: number;
  fontFamilyCss: string;
  fontSize: number;
}

interface ThemeContextValue {
  settings: AppSettings;
  resolved: ResolvedThemeTokens;
  activeCustomTheme: CustomTheme | null;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveFontStack(fontFamily: AppSettings['fontFamily']): string {
  switch (fontFamily) {
    case 'DM Sans':
      return "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    case 'Outfit':
      return "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    case 'Public Sans':
      return "'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    case 'JetBrains Mono':
      return "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
    case 'system-ui':
      return "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    case 'Plus Jakarta Sans':
    default:
      return "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  }
}

export function resolveThemeTokens(settings: AppSettings): {
  resolved: ResolvedThemeTokens;
  activeCustomTheme: CustomTheme | null;
} {
  const fontFamilyCss = resolveFontStack(settings.fontFamily);
  const fontSize = Math.max(12, Math.min(18, settings.fontSize || 14));

  if (settings.themeMode === 'custom' && settings.activeCustomThemeId) {
    const custom =
      settings.customThemes.find((t) => t.id === settings.activeCustomThemeId) ??
      settings.customThemes[0] ??
      null;
    if (custom) {
      return {
        activeCustomTheme: custom,
        resolved: {
          isDark: custom.isDark,
          bgBase: custom.bgBase,
          bgContainer: custom.bgContainer,
          bgElevated: custom.bgElevated,
          colorPrimary: custom.colorPrimary,
          colorText: custom.colorText,
          colorTextSecondary: custom.isDark ? '#9ca3af' : '#4b5563',
          borderColor: custom.borderColor,
          noteTintStrength: custom.noteTintStrength,
          fontFamilyCss,
          fontSize,
        },
      };
    }
  }

  if (settings.themeMode === 'pure-dark') {
    return {
      activeCustomTheme: null,
      resolved: {
        isDark: true,
        bgBase: '#050507',
        bgContainer: '#0d0e12',
        bgElevated: '#14161d',
        colorPrimary: '#1677ff',
        colorText: '#e6e8ef',
        colorTextSecondary: '#9ca3af',
        borderColor: '#222530',
        noteTintStrength: 0.2,
        fontFamilyCss,
        fontSize,
      },
    };
  }

  if (settings.themeMode === 'slate-dark') {
    return {
      activeCustomTheme: null,
      resolved: {
        isDark: true,
        bgBase: '#0f172a',
        bgContainer: '#162033',
        bgElevated: '#1e293b',
        colorPrimary: '#38bdf8',
        colorText: '#f1f5f9',
        colorTextSecondary: '#94a3b8',
        borderColor: '#334155',
        noteTintStrength: 0.24,
        fontFamilyCss,
        fontSize,
      },
    };
  }

  return {
    activeCustomTheme: null,
    resolved: {
      isDark: false,
      bgBase: '#f3f4f6',
      bgContainer: '#ffffff',
      bgElevated: '#ffffff',
      colorPrimary: '#1677ff',
      colorText: '#14171a',
      colorTextSecondary: '#59606a',
      borderColor: '#e2e5ea',
      noteTintStrength: 0.85,
      fontFamilyCss,
      fontSize,
    },
  };
}

export const StickyThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const liveSettings = useLiveQuery(() => db.settings.get('app'), [], DEFAULT_SETTINGS);
  const settings = liveSettings ?? DEFAULT_SETTINGS;

  const { resolved, activeCustomTheme } = useMemo(() => resolveThemeTokens(settings), [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolved.isDark);
    root.style.setProperty('--app-font-family', resolved.fontFamilyCss);
    root.style.setProperty('--app-font-size', `${resolved.fontSize}px`);
    root.style.setProperty('--app-bg', resolved.bgBase);
    root.style.setProperty('--app-surface', resolved.bgContainer);
    root.style.setProperty('--app-text', resolved.colorText);
    root.style.setProperty('--app-border', resolved.borderColor);
    root.style.setProperty('--app-scroll-track', resolved.isDark ? resolved.bgContainer : resolved.bgBase);
    root.style.setProperty('--app-scroll-thumb', resolved.isDark ? resolved.borderColor : '#cbd5e1');
    root.style.setProperty('--app-scroll-thumb-hover', resolved.colorPrimary);
  }, [resolved]);

  const contextValue = useMemo<ThemeContextValue>(
    () => ({ settings, resolved, activeCustomTheme }),
    [settings, resolved, activeCustomTheme],
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      <ConfigProvider
        theme={{
          algorithm: resolved.isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            colorPrimary: resolved.colorPrimary,
            colorBgBase: resolved.bgBase,
            colorBgContainer: resolved.bgContainer,
            colorBgElevated: resolved.bgElevated,
            colorBgLayout: resolved.bgBase,
            colorText: resolved.colorText,
            colorTextSecondary: resolved.colorTextSecondary,
            colorBorder: resolved.borderColor,
            colorBorderSecondary: resolved.borderColor,
            fontFamily: resolved.fontFamilyCss,
            fontSize: resolved.fontSize,
            borderRadius: 8,
          },
          components: {
            Drawer: {
              colorBgElevated: resolved.bgContainer,
            },
            Modal: {
              contentBg: resolved.bgContainer,
              headerBg: resolved.bgContainer,
            },
            Card: {
              colorBgContainer: resolved.bgContainer,
            },
            Input: {
              colorBgContainer: resolved.isDark ? resolved.bgElevated : resolved.bgContainer,
            },
            Select: {
              colorBgContainer: resolved.isDark ? resolved.bgElevated : resolved.bgContainer,
              colorBgElevated: resolved.bgElevated,
            },
            DatePicker: {
              colorBgContainer: resolved.isDark ? resolved.bgElevated : resolved.bgContainer,
              colorBgElevated: resolved.bgElevated,
            },
          },
        }}
      >
        <AntApp>{children}</AntApp>
      </ConfigProvider>
    </ThemeContext.Provider>
  );
};

export function useStickyTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useStickyTheme must be used inside StickyThemeProvider');
  }
  return ctx;
}
