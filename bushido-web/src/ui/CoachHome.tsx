import { useEffect, useState } from 'react';
import { type Day, formatDay, mondayOf, weekday, weekdayName } from '../core/dates';
import { byTurn, checked, dueOf, planReview, type Review } from '../core/review';
import type { Client } from '../core/source';
import { dayStatus, type DayStatus, type Overview, overview } from '../core/stats';
import type { Remap, Save } from './App';
import { ClientDetail } from './ClientDetail';
import { days, DOW, percent, signed, withUnit } from './format';
import { Icon } from './Icon';
import { DayPick, relative } from './Review';

export interface Reviews { load: (id: string) => Review | null; store: (id: string, r: Review) => void }
interface Props { clients: Client[]; today: Day; save: Save; remap: Remap; reviews: Reviews; add?: () => void }

/** Why a client needs attention, most pressing first. */
export function reasons(c: Client, o: Overview): string[] {
  if (!c.tracker.days.size) return ['Tabulku nejde přečíst'];
  return [
    ...(o.missing >= 3 ? [`${days(o.missing)} ze 7 bez odpovědí`] : []),
    ...(o.badSleep ? ['Třikrát za sebou krátký spánek'] : []),
    ...(o.kcal !== null && Math.abs(o.kcal - 1) > 0.1 ? [`Kalorie na ${percent(o.kcal)} cíle`] : []),
  ];
}

interface Item { c: Client; o: Overview; why: string[]; r: Review | null }
const PAGE = 'Bushido coaching';
const people = (n: number) => (n === 1 ? 'jednoho klienta' : `${n} ${n < 5 ? 'klienty' : 'klientů'}`);

export function CoachHome({ clients, today, save, remap, reviews, add }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [plan, setPlan] = useState<Record<string, Review>>({});
  const set = (id: string, r: Review) => { reviews.store(id, r); setPlan((p) => ({ ...p, [id]: r })); };
  const show = (id: string | null) => { setOpen(id); scrollTo(0, 0); };

  const all: Item[] = clients.map((c) => { const o = overview(c.tracker, today); return { c, o, why: reasons(c, o), r: plan[c.source.id] ?? reviews.load(c.source.id) }; })
    .sort((a, b) => byTurn(a.r, b.r) || b.why.length - a.why.length || a.c.name.localeCompare(b.c.name, 'cs'));
  const now = all.filter((x) => x.r && dueOf(x.r) <= today), later = all.filter((x) => x.r && dueOf(x.r) > today), unset = all.filter((x) => !x.r);
  const n = now.length;

  // The tab reminds even while the coach is elsewhere in the browser.
  useEffect(() => { document.title = n ? `(${n}) ${PAGE}` : PAGE; return () => { document.title = PAGE; }; }, [n]);

  const current = all.find((x) => x.c.source.id === open);
  if (current) {
    const next = now.find((x) => x !== current);
    return <ClientDetail key={open} client={current.c} today={today} save={save} remap={remap} close={() => show(null)}
      review={current.r} setReview={(r) => set(open!, r)} next={next ? { name: next.c.name, go: () => show(next.c.source.id) } : null} />;
  }

  return (
    <main className="page">
      <div className="pagehead"><div><h1>{!clients.length ? 'Zatím žádní klienti' : n ? `Na řadě máš ${people(n)}` : 'Dnes nemáš žádnou kontrolu'}</h1>
        <p className="muted rv-date">{weekdayName(today)} {formatDay(today)}</p></div>
        {add && <button className="outline gold" onClick={add}><Icon name="plus" size={20} weight={2.6} />Přidat klienta</button>}</div>
      {clients.length > 0 && <Plan all={all} today={today} show={show} />}
      {n > 0 && <section className="attention" aria-label="Na řadě">
        {now.map(({ c, o, why, r }) => (
          <article className="paper-card" key={c.source.id}>
            <span className={`rv-tag${dueOf(r!) < today ? ' rv-late' : ''}`}>{relative(dueOf(r!), today)}</span>
            <h2>{c.name}</h2>{why.length ? <strong>{why[0]}</strong> : <strong className="rv-calm">Nic nevybočuje</strong>}
            <p>{[...why.slice(1), ...(o.missing && o.lastFilled ? [`Poslední odpovědi ${formatDay(o.lastFilled)}`] : []), ...(o.weightChange !== null ? [`Váha za týden ${signed(o.weightChange)}`] : [])].join(' · ')}</p>
            <div className="row"><div className="inset"><Strip client={c} today={today} /></div>
              <div className="rv-act"><button className="outline" aria-label={`${c.name}: zkontrolováno`} onClick={() => set(c.source.id, checked(r!, today))}>Hotovo</button>
                <button className="primary" aria-label={`Otevřít ${c.name}`} onClick={() => show(c.source.id)}>Otevřít<Icon name="right" size={18} weight={3} /></button></div></div>
          </article>
        ))}
      </section>}
      {later.length > 0 && <section>
        <h2 className="between">Další v pořadí</h2>
        <ul className="fine">{later.map((x) => <li key={x.c.source.id}><Row x={x} today={today} show={show} /></li>)}</ul>
      </section>}
      {unset.length > 0 && <section>
        <h2 className="between">Bez dne kontroly</h2>
        <ul className="fine">{unset.map((x) => <li key={x.c.source.id}><Row x={x} today={today} show={show} />
          <div className="rv-pick"><span>Kdy kontrolovat?</span><DayPick name={x.c.name} value={null} pick={(d) => set(x.c.source.id, planReview(null, d, today))} /></div></li>)}</ul>
      </section>}
    </main>
  );
}

/** The coach's week: who is checked on which day. */
function Plan({ all, today, show }: { all: Item[]; today: Day; show: (id: string) => void }) {
  const monday = mondayOf(today);
  return (
    <section className="rv-week" aria-label="Kontroly v týdnu">{DOW.map((d, i) => {
      const mine = all.filter((x) => x.r?.weekday === i), left = mine.filter((x) => dueOf(x.r!) <= monday + i);
      return <div key={d} className={i === weekday(today) ? 'rv-today' : ''}><h2>{d}<small>{formatDay(monday + i)}</small></h2>
        <em className={!mine.length ? 'rv-none' : left.some((x) => dueOf(x.r!) <= today) ? 'rv-left' : left.length ? '' : 'rv-ok'} aria-label={`${mine.length} kontrol`}>{mine.length && !left.length ? <Icon name="check" size={18} weight={3.6} /> : mine.length || '–'}</em>
        {mine.map((x) => <button key={x.c.source.id} className={dueOf(x.r!) < today ? 'rv-late' : ''} onClick={() => show(x.c.source.id)}>
          {!left.includes(x) && <Icon name="check" size={15} weight={4} />}{x.c.name}</button>)}</div>;
    })}</section>
  );
}

function Row({ x: { c, o, why, r }, today, show }: { x: Item; today: Day; show: (id: string) => void }) {
  return <button onClick={() => show(c.source.id)}>
    <b>{c.name}{r && <small className="rv-when">{relative(dueOf(r), today)}{r.at === today && <> · dnes hotovo</>}</small>}{why.map((w) => <small className="rv-warn" key={w}>{w}</small>)}</b><Strip client={c} today={today} />
    <span><i>Ø váha</i>{o.weight === null ? '–' : withUnit('weight', o.weight)}</span>
    <span><i>Za týden</i>{o.weightChange === null ? '–' : signed(o.weightChange)}</span>
    <span><i>Kalorie</i>{o.kcal === null ? '–' : percent(o.kcal)}</span></button>;
}

const NAMES: Record<DayStatus, string> = { full: 'vyplněno', partial: 'něco chybí', few: 'většina chybí', empty: 'prázdné', none: 'není v tabulce' };
function Strip({ client, today }: { client: Client; today: Day }) {
  const list = Array.from({ length: 7 }, (_, i) => dayStatus(client.tracker, today - 7 + i));
  return <span className="plates" role="img" aria-label={`Posledních 7 dní: ${list.map((s) => NAMES[s]).join(', ')}`}>{list.map((s, i) => <i key={i} className={s} />)}</span>;
}
