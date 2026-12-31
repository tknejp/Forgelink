import { useEffect, useState } from 'react';

/** The page is part of the address, so the phone's back button goes back in the app instead of closing it. */
const parts = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
export function useRoute() {
  const [route, set] = useState(parts);
  useEffect(() => {
    const f = () => set(parts());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return route;
}
export const href = (...to: string[]) => `#/${to.map(encodeURIComponent).join('/')}`;
export const go = (...to: string[]) => { location.hash = href(...to); scrollTo(0, 0); };

export function useMedia(query: string) {
  const [on, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query), f = () => set(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}
export const usePhone = () => useMedia('(max-width: 899px)');
