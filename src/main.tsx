import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { applySavedTheme } from './components/ThemeModal';
import { initGlobalTapHaptics } from './lib/haptics';
import './index.css';

applySavedTheme();
initGlobalTapHaptics();

// Automatically fetch & activate the latest GateFlow version whenever a user opens an old tab/PWA
registerSW({
  immediate: true,
  onNeedRefresh() {
    window.location.reload();
  },
  onRegisteredSW(_swUrl, r) {
    if (r) {
      // Check for updates every time app is opened/resumed
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          r.update().catch(() => {});
        }
      });
    }
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
