import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';

import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

registerSW({
  immediate: true,
});

// Lock zoom (pinch, double-tap, Ctrl/Cmd wheel & keyboard) and copy/selection across PWA
function installPwaZoomAndCopyGuards() {
  const isEditableTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  };

  // Block iOS Safari pinch gestures
  const blockGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', blockGesture, { passive: false });
  document.addEventListener('gesturechange', blockGesture, { passive: false });
  document.addEventListener('gestureend', blockGesture, { passive: false });

  // Block multi-touch pinch zoom on mobile browsers
  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Block rapid double-tap zoom on iOS/Android
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300 && !isEditableTarget(e.target)) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false }
  );

  // Block Ctrl/Cmd + scroll wheel zoom
  window.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Block Ctrl/Cmd zoom shortcuts and copy shortcuts
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === '+' || key === '=' || key === '-' || key === '_' || key === '0') {
        e.preventDefault();
      }
      if (key === 'c' || key === 'x') {
        e.preventDefault();
      }
    }
  });

  // Block copy, cut, context menu, and text selection outside inputs
  document.addEventListener('copy', (e: ClipboardEvent) => {
    e.preventDefault();
  });
  document.addEventListener('cut', (e: ClipboardEvent) => {
    e.preventDefault();
  });
  document.addEventListener('contextmenu', (e: MouseEvent) => {
    if (!isEditableTarget(e.target)) {
      e.preventDefault();
    }
  });
  document.addEventListener('selectstart', (e: Event) => {
    if (!isEditableTarget(e.target)) {
      e.preventDefault();
    }
  });
}

installPwaZoomAndCopyGuards();

createRoot(document.getElementById('root')!).render(<App />);
