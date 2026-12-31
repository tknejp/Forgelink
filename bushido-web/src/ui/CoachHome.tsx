import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { type Day, formatDay, mondayOf, weekday, weekdayName } from '../core/dates';
import { byTurn, dueOf, type Review } from '../core/review';
import type { Client } from '../core/source';
import { dayStatus, type Overview, overview } from '../core/stats';
import type { Remap, Save, Weeks } from './App';
import { ClientPage } from './ClientPage';
import { STATUS } from './DayTab';
import { days, DOW, fullDay, num, percent, signed, upper, withUnit } from './format';
import { go, href, usePhone, useRoute } from './hooks';
import { Icon } from './Icon';
import { Avatar, Head, Logo, Me } from './parts';
import { type AccountProps, Settings } from './Settings';

export interface Reviews { load: (id: string) => Review | null; store: (id: string, r: Review) => void }
interface Props { clients: Client[]; today: Day; save: Save; remap: Remap; weeks: Weeks; reviews: Reviews; me: AccountProps; banner: ReactNode }
export interface Item { c: Client; id: string; o: Overview; why: string[]; r: Review | null; due: Day | null }

/** Why a client needs attention, most pressing first. */
export function reasons(c: Client, o: Overview): string[] {
  if (!c.tracker.days.size) return ['Tabulku nejde přečíst'];
  return [
    ...(o.missing >= 3 ? [`${days(o.missing)} bez odpovědí`] : []),
    ...(o.badSleep ? ['3× krátký spánek'] : []),
    ...(o.kcal !== null && Math.abs(o.kcal - 1) > 0.1 ? [o.kcal < 1 ? 'Málo kalorií' : 'Moc kalorií'] : []),
  ];
}

export const relative = (day: Day, today: Day) =>
  day < today ? `${days(today - day)} po termínu` : day === today ? 'Dnes' : day === today + 1 ? 'Zítra' : `${DOW[weekday(day)]} ${formatDay(day)}`;
const PAGE = 'Bushido Coaching';
const checks = (n: number) => `${n} ${n === 1 ? 'kontrola' : n < 5 ? 'kontroly' : 'kontrol'}`;

export function CoachHome({ clients, today, save, remap, weeks, reviews, me, banner }: Props) {
  const [page = '', id, tab] = useRoute();
  const phone = usePhone();
  const [plan, setPlan] = useState<Record<string, Review>>({});
  const set = (key: string, r: Review) => { reviews.store(key, r); setPlan((p) => ({ ...p, [key]: r })); };

  const facts = useMemo(() => clients.map((c) => { const o = overview(c.tracker, today); return { c, id: c.source.id, o, why: reasons(c, o) }; }), [clients, today]);
  const all: Item[] = facts.map((f) => { const r = plan[f.id] ?? reviews.load(f.id); return { ...f, r, due: r && dueOf(r) }; })
    .sort((a, b) => byTurn(a.r, b.r) || b.why.length - a.why.length || a.c.name.localeCompare(b.c.name, 'cs'));
  const now = all.filter((x) => x.due !== null && x.due <= today), n = now.length;

  // The tab reminds even while the coach is elsewhere in the browser.
  useEffect(() => { document.title = n ? `(${n}) ${PAGE}` : PAGE; return () => { document.title = PAGE; }; }, [n]);

  const current = page === 'klient' ? all.find((x) => x.id === id) : undefined;
  const first = now[0] ?? all[0];
  const side = (
    <aside className="side"><a className="brand" href={href()}><Logo size={40} /><span>Bushido<small>Coaching</small></span></a>
      <nav aria-label="Hlavní">
        <a href={href()} aria-current={page === '' ? 'page' : undefined}><Icon name="people" />Klienti</a>
        {first && <a href={href('klient', first.id)} aria-current={current ? 'page' : undefined}><Icon name="done" />Kontroly{n > 0 && <em>{n}</em>}</a>}
      </nav>
      {me.demo && <span className="tag">Ukázka</span>}
      <a className="end" href={href('nastaveni')} aria-current={page === 'nastaveni' ? 'page' : undefined}><Avatar name={me.name} size={28} />Nastavení</a></aside>
  );
  const body = page === 'nastaveni' ? <Settings {...me} />
    : current ? <ClientPage key={current.id} item={current} tab={tab ?? 'kontrola'} today={today} phone={phone} save={save} remap={remap} weeks={weeks}
      set={(r) => set(current.id, r)} next={now.find((x) => x !== current) ?? null} />
      : <List all={all} now={now} today={today} phone={phone} me={me} />;
  return (
    <div className={`coach${current && !phone && (tab ?? 'kontrola') === 'kontrola' ? ' checking' : ''}`}>
      {!phone && (current && (tab ?? 'kontrola') === 'kontrola' ? <Queue all={all} now={now} current={current} today={today} /> : side)}
      <main>{banner}{body}</main>
    </div>
  );
}

function Queue({ all, now, current, today }: { all: Item[]; now: Item[]; current: Item; today: Day }) {
  const row = (x: Item) => <a key={x.id} href={href('klient', x.id)} aria-current={x === current ? 'page' : undefined}><Avatar name={x.c.name} size={34} /><span><b>{x.c.name}</b>
    <small className={x.due !== null && x.due < today ? 'warn' : x.due === today ? 'red' : x.r?.at === today ? 'ok' : ''}>{x.r?.at === today ? 'zkontrolováno' : x.due === null ? 'bez dne kontroly' : relative(x.due, today).toLowerCase()}</small></span></a>;
  const done = all.filter((x) => x.r?.at === today && !now.includes(x)), rest = all.filter((x) => !now.includes(x) && !done.includes(x));
  return <aside className="side queue"><a className="back" href={href()}><Logo size={34} /><Icon name="left" size={18} />Klienti</a>
    {now.length + done.length > 0 && <><h2>Na řadě</h2>{now.map(row)}{done.map(row)}</>}
    {rest.length > 0 && <><h2>Potom</h2>{rest.map(row)}</>}</aside>;
}

type Filter = 'all' | 'now' | 'odd' | 'none';
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function List({ all, now, today, phone, me }: { all: Item[]; now: Item[]; today: Day; phone: boolean; me: AccountProps }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const n = now.length, title = !all.length ? 'Zatím žádní klienti' : phone ? (n ? `Dnes ${checks(n)}` : 'Klienti') : n ? `Dnes máš ${n === 1 ? '1 kontrolu' : checks(n)}` : 'Dnes nemáš žádnou kontrolu';
  const add = !me.demo && (phone ? <button className="square" aria-label="Přidat klienta" onClick={me.change}><Icon name="plus" /></button> : <button className="btn red" onClick={me.change}><Icon name="plus" size={18} weight={2.4} />Přidat klienta</button>);
  const head = phone ? <Head title={title} sub={fullDay(today)}>{add}<Me name={me.name} /></Head>
    : <div className="pagehead"><div><h1>{title}</h1><p className="muted">{fullDay(today)}</p></div>{add}</div>;
  if (!all.length) return <>{head}<div className="column"><p className="muted">Přidej tabulku prvního klienta. Musí ji mít s tebou nasdílenou s právem úprav.</p></div></>;

  const is: Record<Filter, (x: Item) => boolean> = { all: () => true, now: (x) => now.includes(x), odd: (x) => x.why.length > 0, none: (x) => !x.r };
  const rows = all.filter((x) => is[filter](x) && plain(x.c.name).includes(plain(q)));
  if (phone) {
    const rest = all.filter((x) => !now.includes(x));
    return <>{head}<Plan all={all} today={today} phone />
      <div className="column">
        {now.map((x) => <article className="card turn" key={x.id}><div><Avatar name={x.c.name} size={42} /><div><h2>{x.c.name}</h2><small className={x.why.length ? 'warn' : ''}>{x.why[0] ?? 'V pořádku'}</small></div><Turn x={x} today={today} /></div>
          <a className="btn red" href={href('klient', x.id)}>Zkontrolovat</a></article>)}
        {rest.length > 0 && <section className="card list"><h2>{n ? 'Další v pořadí' : 'V pořadí'}</h2>{rest.map((x) => <a key={x.id} href={href('klient', x.id)}><Avatar name={x.c.name} size={36} />
          <span><b>{x.c.name}</b><small className={x.why.length ? 'warn' : ''}>{x.why[0] ?? 'V pořádku'}</small></span><small>{x.due === null ? 'Bez dne' : relative(x.due, today)}</small></a>)}</section>}
      </div></>;
  }
  return <>
    {head}<Plan all={all} today={today} />
    <div className="tools"><div role="group" aria-label="Filtr klientů">{([['all', 'Všichni'], ['now', 'Na řadě'], ['odd', 'Vybočují'], ['none', 'Bez dne']] as [Filter, string][]).map(([k, label]) => (
      <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label} <span>{all.filter(is[k]).length}</span></button>))}</div>
      <label><Icon name="search" size={18} /><input aria-label="Hledat klienta" placeholder="Hledat klienta" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
    <div className="table people"><table><thead><tr><th scope="col">Klient</th><th scope="col">Kontrola</th><th scope="col">Posledních 7 dní</th><th scope="col">Ø váha a změna</th><th scope="col">Ø kalorie proti cíli</th><th scope="col">Čeho si všimnout</th><th scope="col"><span className="sr">Akce</span></th></tr></thead>
      <tbody>{rows.map((x) => { const { o } = x, off = o.kcal !== null && Math.abs(o.kcal - 1) > 0.1; return <tr key={x.id} onClick={() => go('klient', x.id)}>
        <th scope="row"><Avatar name={x.c.name} size={34} />{x.c.name}</th>
        <td><Turn x={x} today={today} /></td>
        <td><Strip c={x.c} today={today} /></td>
        <td><b>{o.weight === null ? '–' : withUnit('weight', o.weight)}</b><small>{o.weightChange === null ? '' : signed(o.weightChange)}</small></td>
        <td>{o.eaten === null ? '–' : <><b>{num('kcal', o.eaten)}</b>{o.kcal !== null && <><b className={off ? 'warn' : ''}>{percent(o.kcal)}</b><span className="gauge" aria-hidden="true"><i /><s className={off ? 'off' : ''} style={{ left: `${Math.max(0, Math.min(100, (o.kcal - 0.7) / 0.006))}%` }} /></span></>}</>}</td>
        <td className={x.why.length ? 'warn' : 'muted'}>{x.why.join(', ') || 'V pořádku'}</td>
        <td><a className={`btn small${now.includes(x) ? ' red' : ''}`} aria-label={`${now.includes(x) ? 'Zkontrolovat' : 'Otevřít'} ${x.c.name}`} href={href('klient', x.id)} onClick={(e) => e.stopPropagation()}>{now.includes(x) ? 'Zkontrolovat' : x.r ? 'Otevřít' : 'Nastavit den'}</a></td></tr>; })}</tbody></table>
      {!rows.length && <p className="muted nobody">Nikdo takový tu není. Zkus jiný filtr nebo jméno.</p>}</div>
  </>;
}

const Turn = ({ x, today }: { x: Item; today: Day }) => <span className={`chip ${x.due === null ? 'none' : x.due < today ? 'late' : x.due === today ? 'now' : ''}`}>{x.due === null ? 'Bez dne' : relative(x.due, today)}</span>;

/** The coach's week: who is checked on which day. */
function Plan({ all, today, phone = false }: { all: Item[]; today: Day; phone?: boolean }) {
  const monday = mondayOf(today);
  return <section className={phone ? 'plan small' : 'card plan'} aria-label="Kontroly v týdnu">{DOW.map((d, i) => {
    const mine = all.filter((x) => x.r?.weekday === i), left = mine.filter((x) => x.due! <= monday + i), late = left.some((x) => x.due! < today);
    return <div key={d} className={i === weekday(today) ? 'now' : ''}><h2>{d} <small>{formatDay(monday + i)}</small></h2>
      {phone ? <em className={!mine.length ? 'none' : late ? 'late' : left.length && i === weekday(today) ? 'now' : ''} aria-label={`${weekdayName(monday + i)}: ${checks(mine.length)}`}>{!mine.length ? '–' : left.length ? left.length : <Icon name="check" size={17} weight={3.4} />}</em>
        : mine.map((x) => <a key={x.id} href={href('klient', x.id)} className={x.due! < today ? 'warn' : left.includes(x) ? '' : 'muted'}>{!left.includes(x) && <Icon name="check" size={14} weight={3.4} />}{x.c.name}</a>)}</div>;
  })}</section>;
}

function Strip({ c, today }: { c: Client; today: Day }) {
  const seven = Array.from({ length: 7 }, (_, i) => dayStatus(c.tracker, today - 7 + i));
  return <span className="days7" role="img" aria-label={`Posledních 7 dní: ${seven.map((s) => STATUS[s]).join(', ')}`}>{seven.map((s, i) => <i key={i} className={s} title={`${upper(weekdayName(today - 7 + i))}: ${STATUS[s]}`} />)}</span>;
}
