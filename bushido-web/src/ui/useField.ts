import { useEffect, useRef, useState } from 'react';

/**
 * Typed text that is handed over once, when the person leaves the field, the
 * page is hidden or the field disappears; with `pause` also after not typing.
 */
export function useField(commit: (text: string) => void, pause?: number) {
  const [text, setText] = useState<string | null>(null);
  const waiting = useRef<string | null>(null);
  const latest = useRef(commit);
  latest.current = commit;
  const flush = () => {
    const t = waiting.current;
    waiting.current = null;
    if (t !== null) latest.current(t);
  };
  useEffect(() => {
    if (text === null || !pause) return;
    const t = setTimeout(flush, pause);
    return () => clearTimeout(t);
  }, [text, pause]);
  useEffect(() => {
    const hidden = () => { if (document.hidden) flush(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); flush(); };
  }, []);
  return {
    text,
    /** Show this text for editing without counting it as a change. */
    open: (t: string) => setText(t),
    type: (t: string) => { waiting.current = t; setText(t); },
    /** Forget what was typed. */
    cancel: () => { waiting.current = null; setText(null); },
    leave: () => { flush(); setText(null); },
  };
}
