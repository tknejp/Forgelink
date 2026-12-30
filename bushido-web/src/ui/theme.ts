export type Theme = 'dark' | 'light';
const KEY = 'bushido.theme';
const system = matchMedia('(prefers-color-scheme: light)');

function chosen(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'light' ? v : null;
  } catch { return null; } // storage blocked: follow the system
}

export const currentTheme = (): Theme => chosen() ?? (system.matches ? 'light' : 'dark');

export function applyTheme(t = currentTheme()) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f3eded' : '#0a090a');
}

/** Until the person picks one, the look follows the device. */
export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* lasts for this visit only */ }
  applyTheme(t);
}

export function onSystemTheme(f: () => void) {
  const g = () => { if (!chosen()) { applyTheme(); f(); } };
  system.addEventListener('change', g);
  return () => system.removeEventListener('change', g);
}
