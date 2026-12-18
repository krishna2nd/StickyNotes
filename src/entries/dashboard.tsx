import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DashboardApp } from '../components/DashboardApp';
import { StickyThemeProvider } from '../state/ThemeContext';
import '../index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StickyThemeProvider>
      <DashboardApp isNewTabOverrideMode />
    </StickyThemeProvider>
  </StrictMode>,
);
