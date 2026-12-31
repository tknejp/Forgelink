import { useEffect, useRef, useState } from 'react';
import type { Day } from '../core/dates';
import { FIELD_IDS, type FieldId } from '../core/fields';
import { SignedOut, signIn } from '../core/google';
import type { Client } from '../core/source';
import { dropDrafts, parkDrafts, takeDrafts } from '../core/store';
import { type DayRow, parseNumber, type Patch, planDay } from '../core/tracker';
import type { Save } from './App';

export type Draft = Partial<Record<FieldId, string | number | boolean>>;

/** What a draft really changes in the sheet. */
export function patchOf(row: DayRow | undefined, draft: Draft): Patch {
  const patch: Patch = {};
  for (const f of FIELD_IDS) {
    const v = draft[f], cell = row?.cells[f];
    if (v === undefined || !cell) continue;
    const now = typeof v === 'boolean' ? cell.value === true : typeof v === 'number' ? parseNumber(cell.value) : String(cell.value ?? '');
    if (v !== now) patch[f] = v;
  }
  return patch;
}

interface Sent { day: Day; ids: FieldId[] }
const about = (s: Sent | null, day: Day, ids: FieldId[]) => s?.day === day && s.ids.some((id) => ids.includes(id));

/**
 * Answers go to the sheet as soon as they are given, one write at a time.
 * Lives above the days, so moving to another day never drops an answer.
 */
export function useAutosave(client: Client, save: Save) {
  const [drafts, setDrafts] = useState<Record<Day, Draft>>(() => takeDrafts<Record<Day, Draft>>(client.source.id) ?? {});
  const [busy, setBusy] = useState<Sent | null>(null);
  const [saved, setSaved] = useState<Sent | null>(null);
  const [problem, setProblem] = useState<Sent & { text: string; signIn?: () => void } | null>(null);

  const waiting = Object.keys(drafts).map(Number).find((d) => Object.keys(patchOf(client.tracker.days.get(d), drafts[d])).length > 0);
  const pending = waiting !== undefined;
  const latest = useRef(save);
  latest.current = save;
  const now = useRef({ client, drafts });
  now.current = { client, drafts };
  // Leaving the client before the queue is empty still sends the rest.
  useEffect(() => () => {
    const { client: c, drafts: all } = now.current;
    for (const d of Object.keys(all).map(Number)) {
      const patch = patchOf(c.tracker.days.get(d), all[d]);
      if (Object.keys(patch).length) latest.current(c.source.id, (t) => planDay(t, d, patch)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (waiting === undefined || busy !== null || problem) return;
    const sent = drafts[waiting], patch = patchOf(client.tracker.days.get(waiting), sent);
    const what: Sent = { day: waiting, ids: Object.keys(patch) as FieldId[] };
    setBusy(what);
    latest.current(client.source.id, (t) => planDay(t, waiting, patch)).then(() => {
      // Keep only what was changed again meanwhile.
      setDrafts((all) => ({ ...all, [waiting]: Object.fromEntries(Object.entries(all[waiting] ?? {}).filter(([f, v]) => sent[f as FieldId] !== v)) }));
      setSaved(what);
    }, (e: Error) => setProblem({ ...what, text: e.message, signIn: e instanceof SignedOut ? signIn : undefined })).finally(() => setBusy(null));
  }, [drafts, busy, problem, waiting, client]);

  // Signing in again leaves the page: the answers wait in this tab and go out afterwards.
  const parked = !!problem?.signIn;
  useEffect(() => {
    if (parked) parkDrafts(client.source.id, drafts);
    else if (!pending) dropDrafts();
  }, [parked, pending, drafts]);
  useEffect(() => {
    const again = () => setProblem((p) => (p?.signIn ? p : null));
    addEventListener('online', again);
    return () => removeEventListener('online', again);
  }, []);

  useEffect(() => {
    if (!pending || parked) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [pending, parked]);

  return {
    draft: (day: Day): Draft => drafts[day] ?? {},
    set: (day: Day, f: FieldId, v: string | number | boolean) => { setProblem(null); setDrafts((all) => ({ ...all, [day]: { ...all[day], [f]: v } })); },
    /** How saving goes for these fields of a day. */
    state: (day: Day, ids: FieldId[]) => {
      if (about(problem, day, ids)) return 'failed' as const;
      const mine = Object.keys(patchOf(client.tracker.days.get(day), drafts[day] ?? {})) as FieldId[];
      if (about(busy, day, ids) || mine.some((id) => ids.includes(id))) return 'saving' as const;
      return about(saved, day, ids) ? 'saved' as const : null;
    },
    problem,
    retry: () => setProblem(null),
  };
}
export type Autosave = ReturnType<typeof useAutosave>;
