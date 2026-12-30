import { useEffect, useRef, useState } from 'react';
import type { Day } from '../core/dates';
import { FIELD_IDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { type DayRow, type Patch, planDay } from '../core/tracker';
import type { Save } from './App';

export type Draft = Partial<Record<FieldId, string | boolean>>;

/** What a draft really changes in the sheet. */
export function patchOf(row: DayRow | undefined, draft: Draft): Patch {
  const patch: Patch = {};
  for (const f of FIELD_IDS) {
    const v = draft[f], cell = row?.cells[f];
    if (v === undefined || !cell) continue;
    if (v !== (typeof v === 'boolean' ? cell.value === true : String(cell.value ?? ''))) patch[f] = v;
  }
  return patch;
}

/**
 * Answers go to the sheet as soon as they are given, one write at a time.
 * Lives above the days, so moving to another day never drops an answer.
 */
export function useAutosave(client: Client, save: Save) {
  const [drafts, setDrafts] = useState<Record<Day, Draft>>({});
  const [busy, setBusy] = useState<Day | null>(null);
  const [saved, setSaved] = useState<Day | null>(null);
  const [problem, setProblem] = useState<{ day: Day; text: string } | null>(null);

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
    setBusy(waiting);
    latest.current(client.source.id, (t) => planDay(t, waiting, patch)).then(() => {
      // Keep only what was changed again meanwhile.
      setDrafts((all) => ({ ...all, [waiting]: Object.fromEntries(Object.entries(all[waiting] ?? {}).filter(([f, v]) => sent[f as FieldId] !== v)) }));
      setSaved(waiting);
    }, (e: Error) => setProblem({ day: waiting, text: e.message })).finally(() => setBusy(null));
  }, [drafts, busy, problem, waiting, client]);

  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [pending]);

  return {
    draft: (day: Day): Draft => drafts[day] ?? {},
    set: (day: Day, f: FieldId, v: string | boolean) => { setProblem(null); setDrafts((all) => ({ ...all, [day]: { ...all[day], [f]: v } })); },
    state: (day: Day) => (problem?.day === day ? 'failed' as const : busy === day || Object.keys(patchOf(client.tracker.days.get(day), drafts[day] ?? {})).length ? 'saving' as const : saved === day ? 'saved' as const : null),
    problem,
    retry: () => setProblem(null),
  };
}
export type Autosave = ReturnType<typeof useAutosave>;
