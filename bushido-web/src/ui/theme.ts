export type Look = 'dark' | 'light' | 'auto';
const KEY = 'bushido.theme';
const system = matchMedia('(prefers-color-scheme: light)');

export function currentLook(): Look {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'light' ? v : 'auto';
  } catch { return 'auto'; } // storage blocked: follow the system
}

export function applyLook(look = currentLook()) {
  const t = look === 'auto' ? (system.matches ? 'light' : 'dark') : look;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f3f2f4' : '#0e0e10');
}

export function setLook(look: Look) {
  try { localStorage.setItem(KEY, look); } catch { /* lasts for this visit only */ }
  applyLook(look);
}
system.addEventListener('change', () => applyLook());
