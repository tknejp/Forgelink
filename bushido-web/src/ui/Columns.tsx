import { useState } from 'react';
import { type ColumnRole, FIELD_IDS, FIELDS } from '../core/fields';
import type { Client } from '../core/source';
import { type Column, columnLetter, type Mapping } from '../core/tracker';
import type { Remap } from './App';

/** Columns a person has to decide about: a likely match, or two for one field. */
export const needsAttention = (columns: Column[]) => columns.filter((c) => c.suggestion || c.conflict).length;

export function Columns({ client, remap, close }: { client: Client; remap: Remap; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const change = async (changes: Mapping) => {
    setBusy(true);
    try { await remap(client.source.id, { ...client.mapping, ...changes }); } finally { setBusy(false); }
  };
  return (
    <main className="page narrow">
      <button className="link" onClick={close}>‹ Zpět</button>
      <section className="card">
        <h2>Sloupce v tabulce</h2>
        <p className="muted">Sloupce poznávám podle názvu, na pořadí nezáleží. Co nepoznám s jistotou, do toho nezapisuji, dokud to nepotvrdíš.</p>
        <ul className="columns">
          {client.tracker.columns.map((c) => (
            <li key={c.col} className={c.conflict || c.suggestion ? 'ask' : ''}>
              <div><b>{c.header}</b><span className="muted small">sloupec {columnLetter(c.col)}
                {c.conflict ? ' · stejný význam má víc sloupců, vyber jeden' : c.suggestion ? '' : c.role === 'ignore' ? '' : c.role ? '' : ' · nepoužívá se'}</span></div>
              {c.suggestion ? (
                <div className="confirm">
                  <span>Je to sloupec {FIELDS[c.suggestion].label}?</span>
                  <button className="soft" disabled={busy} onClick={() => change({ [c.key]: c.suggestion! })}>Ano</button>
                  <button className="soft" disabled={busy} onClick={() => change({ [c.key]: 'ignore' })}>Ne</button>
                </div>
              ) : c.role === 'date' && c.how === 'name' ? <span className="muted">Datum</span> : (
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
