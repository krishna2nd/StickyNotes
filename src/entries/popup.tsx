import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { PopupApp } from '../components/PopupApp';
import { ensureSeeded } from '../db/seed';
import { StickyThemeProvider } from '../state/ThemeContext';
import '../index.css';

function PopupRoot() {
  useEffect(() => {
    void ensureSeeded();
  }, []);

  return (
    <StickyThemeProvider>
      <PopupApp />
    </StickyThemeProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PopupRoot />
  </StrictMode>,
);
