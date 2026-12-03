import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { registerPushServiceWorker } from './lib/fcm';

if ('caches' in window) {
  caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('peaceverse24-') && k !== 'peaceverse24-shell-v17')
          .map((k) => caches.delete(k))
      )
    )
    .catch(() => {});
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshed = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !refreshed) {
        refreshed = true;
        window.location.reload();
      }
    });

    registerPushServiceWorker().then((reg) => {
      if (reg && typeof reg.update === 'function') {
        reg.update().catch(() => {});
      }
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </ThemeProvider>
);
