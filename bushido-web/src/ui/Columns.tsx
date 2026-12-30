import { useState } from 'react';
import { type ColumnRole, FIELD_IDS, FIELDS } from '../core/fields';
import type { Client } from '../core/source';
import { type Column, columnLetter, type Mapping } from '../core/tracker';
import { formatDay } from '../core/dates';
import type { Remap } from './App';
import { Icon } from './Icon';

/** Columns a person has to decide about: a likely match, or two for one field. */
export const needsAttention = (columns: Column[]) => columns.filter((c) => c.suggestion || c.conflict).length;

export function Columns({ client, remap, close }: { client: Client; remap: Remap; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const change = async (changes: Mapping) => {
    setBusy(true);
    try { await remap(client.source.id, { ...client.mapping, ...changes }); } finally { setBusy(false); }
  };
  const asks = client.tracker.columns.filter((c) => c.suggestion);
  return (
    <main className="phone">
      <button className="link" onClick={close}><Icon name="left" size={20} weight={3} />Zpět</button>
      <h1>{asks.length ? 'Skoro hotovo, jen potvrdit sloupce' : 'Sloupce máš v pořádku'}</h1>
      <p className="muted">Poznávám je podle názvu, na pořadí nezáleží. Do nejistých nezapisuji, dokud je nepotvrdíš.</p>
      {asks.map((c) => (
        <section className="paper-card" key={c.col}>
          <h2>Je sloupec „{c.header}“ {FIELDS[c.suggestion!].label.toLowerCase()} za den?</h2>
          <Sample client={client} col={c.col} />
          <div className="row"><button className="primary" disabled={busy} onClick={() => change({ [c.key]: c.suggestion! })}>Ano</button>
            <button className="outline" disabled={busy} onClick={() => change({ [c.key]: 'ignore' })}>Ne, něco jiného</button></div>
        </section>
      ))}
      <section className="plate">
        <h2>Všechny sloupce</h2>
        <ul className="columns">
          {client.tracker.columns.filter((c) => !c.suggestion).map((c) => (
            <li key={c.col} className={c.conflict ? 'ask' : ''}>
              <div><b>{c.header}</b><span className="muted small">sloupec {columnLetter(c.col)}
                {c.conflict ? ' · stejný význam má víc sloupců, vyber jeden' : c.role === 'ignore' ? '' : c.role ? '' : ' · nepoužívá se'}</span></div>
              {c.role === 'date' && c.how === 'name' ? <span className="muted">Datum</span> : (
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
                </select>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

/** The last two filled cells, so the person sees what the column holds. */
function Sample({ client, col }: { client: Client; col: number }) {
  const rows = (client.tracker.samples[col] ?? []);
  if (!rows.length) return null;
  return <dl className="sample">{rows.map((r) => <div key={r.day}><dt>{formatDay(r.day)}</dt><dd>{typeof r.value === 'number' ? r.value.toLocaleString('cs-CZ') : String(r.value)}</dd></div>)}</dl>;
}
