import { useState } from 'react';
import { type Day, formatDay } from '../core/dates';
import type { Client } from '../core/source';
import { overview } from '../core/stats';
import type { Remap, Save } from './App';
import { ClientDetail } from './ClientDetail';
import { days, percent, signed, withUnit } from './format';

interface Props { clients: Client[]; today: Day; save: Save; remap: Remap; add?: () => void }

export function CoachHome({ clients, today, save, remap, add }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const current = clients.find((c) => c.source.id === open);
  if (current) return <ClientDetail key={open} client={current} today={today} save={save} remap={remap} close={() => { setOpen(null); scrollTo(0, 0); }} />;

  const list = clients
    .map((c) => {
      const o = overview(c.tracker, today);
      const flags = [
        ...(!c.tracker.days.size ? ['Tabulku nejde přečíst'] : []),
        ...(o.missing >= 3 ? [`Nevyplnil/a ${days(o.missing)} ze 7`] : []),
        ...(o.kcal !== null && Math.abs(o.kcal - 1) > 0.1 ? [`Kalorie na ${percent(o.kcal)}`] : []),
      ];
      return { c, o, flags };
    })
    .sort((a, b) => b.flags.length - a.flags.length || a.c.name.localeCompare(b.c.name, 'cs'));

  return (
    <main className="page">
      <div className="pagehead"><h1>Klienti</h1>{add && <button className="soft" onClick={add}>Přidat klienta</button>}</div>
      <ul className="clients">
        {list.map(({ c, o, flags }) => (
          <li key={c.source.id}>
            <button onClick={() => { setOpen(c.source.id); scrollTo(0, 0); }}>
              <span className="who"><b>{c.name}</b>
                <span className="muted small">{o.lastFilled ? `Naposledy vyplněno ${formatDay(o.lastFilled)}` : 'Zatím nevyplněno'}</span></span>
              <span className="flags">{flags.length ? flags.map((f) => <span className="flag" key={f}>! {f}</span>) : <span className="okay">✓ V pořádku</span>}</span>
              <span className="stat"><i>Ø váha</i><b>{o.weight === null ? '–' : withUnit('weight', o.weight)}</b></span>
              <span className="stat"><i>Za týden</i><b>{o.weightChange === null ? '–' : signed(o.weightChange)}</b></span>
              <span className="stat"><i>Kalorie</i><b>{o.kcal === null ? '–' : percent(o.kcal)}</b></span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
