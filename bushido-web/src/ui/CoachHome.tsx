import { useState } from 'react';
import { type Day, formatDay } from '../core/dates';
import type { Client } from '../core/source';
import { dayStatus, type DayStatus, type Overview, overview } from '../core/stats';
import type { Remap, Save } from './App';
import { ClientDetail } from './ClientDetail';
import { days, percent, signed, withUnit } from './format';
import { Icon } from './Icon';

interface Props { clients: Client[]; today: Day; save: Save; remap: Remap; add?: () => void }

/** Why a client needs attention, most pressing first. */
export function reasons(c: Client, o: Overview): string[] {
  if (!c.tracker.days.size) return ['Tabulku nejde přečíst'];
  return [
    ...(o.missing >= 3 ? [`${days(o.missing)} ze 7 bez odpovědí`] : []),
    ...(o.badSleep ? ['Třikrát za sebou krátký spánek'] : []),
    ...(o.kcal !== null && Math.abs(o.kcal - 1) > 0.1 ? [`Kalorie na ${percent(o.kcal)} cíle`] : []),
  ];
}

export function CoachHome({ clients, today, save, remap, add }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const show = (id: string | null) => { setOpen(id); scrollTo(0, 0); };
  const current = clients.find((c) => c.source.id === open);
  if (current) return <ClientDetail key={open} client={current} today={today} save={save} remap={remap} close={() => show(null)} />;

  const all = clients.map((c) => { const o = overview(c.tracker, today); return { c, o, why: reasons(c, o) }; })
    .sort((a, b) => b.why.length - a.why.length || a.c.name.localeCompare(b.c.name, 'cs'));
  const attention = all.filter((x) => x.why.length), fine = all.filter((x) => !x.why.length);
  const n = attention.length;
  return (
    <main className="page">
      <div className="pagehead"><h1>{!clients.length ? 'Zatím žádní klienti' : !n ? 'Dnes je všechno v pořádku' : n === 1 ? 'Dnes se podívej na jednoho klienta' : `Dnes se podívej na ${n} klienty`.replace(/(\d+) klienty/, (m, k) => (+k > 4 ? `${k} klientů` : m))}</h1>
        {add && <button className="outline gold" onClick={add}><Icon name="plus" size={20} weight={2.6} />Přidat klienta</button>}</div>
      {n > 0 && <section className="attention">
        {attention.map(({ c, o, why }) => (
          <article className="paper-card" key={c.source.id}>
            <h2>{c.name}</h2><strong>{why[0]}</strong>
            <p>{[...why.slice(1), ...(o.lastFilled ? [`Naposledy odpovídal/a ${formatDay(o.lastFilled)}`] : []), ...(o.weightChange !== null ? [`Váha za týden ${signed(o.weightChange)}`] : [])].join(' · ')}</p>
            <div className="row"><div className="inset"><Strip client={c} today={today} /></div><button className="primary" onClick={() => show(c.source.id)}>Otevřít<Icon name="right" size={18} weight={3} /></button></div>
          </article>
        ))}
      </section>}
      {fine.length > 0 && <section>
        <h2 className="between">{n ? 'Ostatním se daří' : 'Klienti'}</h2>
        <ul className="fine">{fine.map(({ c, o }) => (
          <li key={c.source.id}><button onClick={() => show(c.source.id)}><b>{c.name}</b><Strip client={c} today={today} />
            <span><i>Ø váha</i>{o.weight === null ? '–' : withUnit('weight', o.weight)}</span>
            <span><i>Za týden</i>{o.weightChange === null ? '–' : signed(o.weightChange)}</span>
            <span><i>Kalorie z cíle</i>{o.kcal === null ? '–' : percent(o.kcal)}</span></button></li>
        ))}</ul>
      </section>}
    </main>
  );
}

const NAMES: Record<DayStatus, string> = { full: 'vyplněno', partial: 'něco chybí', few: 'většina chybí', empty: 'prázdné', none: 'není v tabulce' };
function Strip({ client, today }: { client: Client; today: Day }) {
  const list = Array.from({ length: 7 }, (_, i) => dayStatus(client.tracker, today - 7 + i));
  return <span className="plates" role="img" aria-label={`Posledních 7 dní: ${list.map((s) => NAMES[s]).join(', ')}`}>{list.map((s, i) => <i key={i} className={s} />)}</span>;
}
