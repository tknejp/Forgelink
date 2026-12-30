import { useState } from 'react';
import { type Day, formatDay } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { type Cell, NUTRITION, parseNumber, type Patch, planDay } from '../core/tracker';
import type { Save } from './App';
import { num } from './format';
import { Icon } from './Icon';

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
    <main className="phone flow">
      <header className="flowhead"><button className="square" aria-label="Zavřít" onClick={close}><Icon name="close" /></button></header>
      <h1>Čísla dne</h1>
      <p className="muted">{formatDay(day, true)}. Co plní Forgelink, může při další synchronizaci přepsat.</p>
      <div className="paper-card inputs">
        {ids.map((id) => {
          const f = FIELDS[id], locked = row.cells[id]!.formula || (row.mislabeled && NUTRITION.includes(id));
          return <label key={id}><span>{f.label}{bad.includes(id) && <em>Zadej {num(id, f.range![0])} až {num(id, f.range![1])}</em>}</span>
            <input inputMode="decimal" placeholder="–" readOnly={locked} aria-invalid={bad.includes(id)} value={draft[id] ?? asText(row.cells[id]!.value)}
              onChange={(e) => setDraft({ ...draft, [id]: e.target.value })} /><i>{f.unit}</i></label>;
        })}
      </div>
      {problem && <p className="notice bad" role="alert">{problem}</p>}
      <div className="under"><button className="primary" disabled={busy || bad.length > 0 || !Object.keys(patch).length} onClick={submit}>{busy ? 'Ukládám…' : 'Uložit čísla'}</button></div>
    </main>
  );
}
