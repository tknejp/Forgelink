import { useState } from 'react';
import type { Day } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { type Cell, NUTRITION, parseNumber, type Patch, planDay } from '../core/tracker';
import type { Save } from './App';
import { num } from './format';

const NUMBERS: FieldId[] = ['weight', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];
const asText = (v: Cell) => {
  const n = parseNumber(v);
  return n === null ? String(v ?? '') : String(Math.round(n * 10) / 10).replace('.', ',');
};

export function Numbers({ client, day, save, close }: { client: Client; day: Day; save: Save; close: () => void }) {
  const row = client.tracker.days.get(day)!;
  const ids = NUMBERS.filter((id) => row.cells[id]);
  const [draft, setDraft] = useState<Partial<Record<FieldId, string>>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const patch: Patch = {};
  const bad: FieldId[] = [];
  for (const id of ids) {
    const v = draft[id]?.trim();
    if (v === undefined || v === asText(row.cells[id]!.value)) continue;
    const n = parseNumber(v), [lo, hi] = FIELDS[id].range!;
    if (v && (n === null || n < lo || n > hi)) bad.push(id);
    else patch[id] = v ? n! : '';
  }
  const submit = async () => {
    setBusy(true);
    setProblem(null);
    try { await save(client.source.id, (t) => planDay(t, day, patch)); close(); } catch (e) { setProblem((e as Error).message); setBusy(false); }
  };
  return (
    <section className="paper-card">
      <div><h2>Čísla dne</h2><p>Co plní Forgelink, může při další synchronizaci přepsat.</p></div>
      <div className="inputs">
        {ids.map((id) => {
          const f = FIELDS[id], locked = row.cells[id]!.formula || (row.mislabeled && NUTRITION.includes(id));
          return <label key={id}><span>{f.label}{bad.includes(id) && <em>Zadej {num(id, f.range![0])} až {num(id, f.range![1])}</em>}</span>
            <input inputMode="decimal" placeholder="–" readOnly={locked} aria-invalid={bad.includes(id)} value={draft[id] ?? asText(row.cells[id]!.value)}
              onChange={(e) => setDraft({ ...draft, [id]: e.target.value })} /><i>{f.unit}</i></label>;
        })}
      </div>
      {problem && <p className="notice bad" role="alert">{problem}</p>}
      <div className="row"><button className="outline" onClick={close}>Zrušit</button><button className="primary" disabled={busy || bad.length > 0 || !Object.keys(patch).length} onClick={submit}>{busy ? 'Ukládám…' : 'Uložit'}</button></div>
    </section>
  );
}
