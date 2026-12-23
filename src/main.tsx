import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applySavedTheme } from './components/ThemeModal';
import { initGlobalTapHaptics } from './lib/haptics';
import './index.css';

applySavedTheme();
initGlobalTapHaptics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
