// Light / dark theme. Starts from the computer's setting, remembers the user's choice in
// localStorage, and sets the `dark` class on <html>. One shared store, so every caller stays in sync.
import { useSyncExternalStore } from 'react';

const KEY = 'tracklink-theme';
const listeners = new Set();
const media = window.matchMedia('(prefers-color-scheme: dark)');

function saved() {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

let theme = saved() ?? (media.matches ? 'dark' : 'light');

function apply(next, fade) {
  theme = next;
  const root = document.documentElement;
  if (fade) {
    root.classList.add('theme-fade'); // a short colour fade, removed again below
    setTimeout(() => root.classList.remove('theme-fade'), 250);
  }
  root.classList.toggle('dark', next === 'dark');
  listeners.forEach((listener) => listener());
}
apply(theme, false);

// until the user picks a theme, follow the computer's setting
media.addEventListener('change', () => {
  if (!saved()) apply(media.matches ? 'dark' : 'light', true);
});

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useTheme() {
  const current = useSyncExternalStore(subscribe, () => theme);
  const toggle = () => {
    const next = current === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the choice just will not persist */
    }
    apply(next, true);
  };
  return { theme: current, isDark: current === 'dark', toggle };
}
