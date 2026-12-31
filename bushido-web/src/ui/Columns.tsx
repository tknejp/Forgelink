import { useState } from 'react';
import { type ColumnRole, FIELD_IDS, FIELDS } from '../core/fields';
import type { Client } from '../core/source';
import type { Column, Mapping } from '../core/tracker';
import { formatDay } from '../core/dates';
import type { Remap } from './App';
import { Head } from './parts';

/** Columns a person has to decide about: a likely match, or two for one field. */
export const needsAttention = (columns: Column[]) => columns.filter((c) => c.suggestion || c.conflict).length;

export function Columns({ client, remap, back, coach = false }: { client: Client; remap: Remap; back: string; coach?: boolean }) {
  const [busy, setBusy] = useState(false);
  const change = async (changes: Mapping) => {
    setBusy(true);
    try { await remap(client.source.id, { ...client.mapping, ...changes }); } finally { setBusy(false); }
  };
  const asks = client.tracker.columns.filter((c) => c.suggestion);
  const known = client.tracker.columns.filter((c) => c.role && !c.conflict).length;
  return <>
    <Head back={back} title={coach ? client.name : 'Moje tabulka'} sub={`Poznali jsme ${known} z ${client.tracker.columns.length} sloupců`} />
    <div className="column">
      {asks.map((c) => (
        <section className="card asked" key={c.col}>
          <h2>Je „{c.header}“ {FIELDS[c.suggestion!].label.toLowerCase()} za den?</h2>
          <Sample client={client} col={c.col} />
          <div className="foot"><button className="btn red" disabled={busy} onClick={() => change({ [c.key]: c.suggestion! })}>Ano</button>
            <button className="btn" disabled={busy} onClick={() => change({ [c.key]: 'ignore' })}>Ne, něco jiného</button></div>
        </section>
      ))}
      <section className="card columns">
        <div><h2>V tabulce</h2><h2>V appce</h2></div>
        {client.tracker.columns.filter((c) => !c.suggestion).map((c) => (
          <div key={c.col} className={c.conflict ? 'warn' : ''}>
            <span>{c.header}{c.conflict && <small>stejný význam má víc sloupců, vyber jeden</small>}</span>
            {c.role === 'date' && c.how === 'name' ? <b>Datum</b> : (
              <select value={c.role ?? 'ignore'} disabled={busy} aria-label={`Význam sloupce ${c.header}`}
                onChange={(e) => {
                  const role = e.target.value as ColumnRole;
                  // Choosing a field here takes it away from a column chosen earlier.
                  const others = Object.fromEntries(client.tracker.columns
                    .filter((o) => o !== c && o.how === 'manual' && o.role === role && role !== 'ignore').map((o) => [o.key, 'ignore' as const]));
                  void change({ ...others, [c.key]: role });
                }}>
                <option value="ignore">Nepoužívat</option>
                {FIELD_IDS.map((id) => <option key={id} value={id}>{FIELDS[id].label}</option>)}
              </select>)}
          </div>
        ))}
      </section>
      <p className="muted">Sloupce poznáváme podle názvu, na pořadí nezáleží. Do nepotvrzených appka nezapisuje.</p>
    </div>
  </>;
}

/** The last filled cells, so the person sees what the column holds. */
function Sample({ client, col }: { client: Client; col: number }) {
  const rows = client.tracker.samples[col] ?? [];
  if (!rows.length) return null;
  return <p className="muted">Poslední hodnoty: {rows.map((r) => `${typeof r.value === 'number' ? r.value.toLocaleString('cs-CZ') : String(r.value)} (${formatDay(r.day)})`).join(', ')}</p>;
}
