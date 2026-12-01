// Light or dark: the setting (Settings window), or Windows' own choice when it is "system".
// The chosen look is also kept in localStorage, so the start-up splash (index.html) is drawn
// in it before the settings have been read.
import type { Theme } from '../main/ipc';

const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
let current: Theme = 'system';

function resolve(theme: Theme): 'light' | 'dark' {
  if (theme === 'system') return query?.matches ? 'light' : 'dark';
  return theme;
}

function apply() {
  const look = resolve(current);
  if (document.documentElement.dataset.theme === look) return;
  document.documentElement.dataset.theme = look;
  try {
    localStorage.setItem('bdb-theme', look);
  } catch {}
  // Canvases (the waveform) draw with the theme's colours, so they redraw.
  window.dispatchEvent(new Event('bdb-theme'));
}

export function setTheme(theme: Theme | undefined) {
  current = theme ?? 'system';
  apply();
}

query?.addEventListener('change', () => current === 'system' && apply());

/** Fades out the start-up splash (index.html) once the app can play. */
export function hideSplash() {
  const s = document.getElementById('splash');
  if (!s || s.classList.contains('gone')) return;
  s.classList.add('gone');
  setTimeout(() => s.remove(), 300);
}
