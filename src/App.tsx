import { useState } from 'react';
import { Modal } from 'antd';
import { DashboardApp } from './components/DashboardApp';
import { PopupApp } from './components/PopupApp';
import { StickyThemeProvider } from './state/ThemeContext';

export default function App() {
  const [popupOpen, setPopupOpen] = useState(false);

  return (
    <StickyThemeProvider>
      <DashboardApp onOpenPopupPreview={() => setPopupOpen(true)} />
      <Modal
        open={popupOpen}
        onCancel={() => setPopupOpen(false)}
        footer={null}
        width={408}
        title="🧩 Browser Extension Quick Popup (360px)"
        destroyOnHidden
      >
        <div className="flex justify-center">
          <PopupApp
            onSaved={() => setPopupOpen(false)}
            onOpenNoteInDashboard={() => setPopupOpen(false)}
          />
        </div>
      </Modal>
    </StickyThemeProvider>
  );
}
