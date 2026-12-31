import { type ReactNode, useEffect, useState } from 'react';
import { type Day, formatDay, mondayOf, toYmd, weekday, weekdayName } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { dayStatus, type DayStatus, missingOf, questionsOf, toFill } from '../core/stats';
import { hasValue, type Tracker } from '../core/tracker';
import { Answers } from './Answers';
import { DOW, fullDay, longDay, upper } from './format';
import { go } from './hooks';
import { Icon } from './Icon';
import { Numbers } from './Numbers';
import { Head } from './parts';
import type { Autosave } from './useAutosave';
import { useSwipe } from './useSwipe';

interface Props { tracker: Tracker; day: Day; today: Day; pick: (d: Day) => void; auto: Autosave; phone: boolean; asking: boolean; avatar: ReactNode }
export const STATUS: Record<DayStatus, string> = { full: 'vyplněno', partial: 'něco chybí', few: 'většina chybí', empty: 'prázdné', none: 'není v tabulce' };
const AT = ['v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu', 'v neděli'];

export function DayTab({ tracker, day, today, pick, auto, phone, asking, avatar }: Props) {
  const [first] = useState(() => Math.min(today, ...tracker.days.keys()));
  const [side, setSide] = useState('');
  const move = (to: Day) => {
    const next = Math.max(first, Math.min(today, to));
    if (next === day) return;
    setSide(next > day ? 'later' : 'earlier');
    pick(next);
  };
  const byDay = useSwipe((by) => move(day + by));
  const byWeek = useSwipe((by) => move(day + by * 7), true);
  const monday = mondayOf(day);

  const row = tracker.days.get(day);
  const usable = !!row && !tracker.duplicates.has(day);
  const others = toFill(tracker, today).filter((d) => d.day !== day);
  const now = day === today;
  const title = now ? 'Dnes' : day === today - 1 ? 'Včera' : upper(weekdayName(day));
  const sub = now || day === today - 1 ? fullDay(day) : longDay(day);

  const asked = usable ? questionsOf(tracker, day) : [], draft = auto.draft(day);
  const left = asked.filter((id) => (draft[id] === undefined ? !hasValue(row, id) : !draft[id])).length;
  const open = asking && usable && phone;
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('still');
    return () => document.body.classList.remove('still');
  }, [open]);

  const strip = <nav className="strip" aria-label="Dny v týdnu" {...byWeek}>
    {!phone && <button className="arrow" aria-label="Předchozí týden" disabled={monday <= first} onClick={() => move(day - 7)}><Icon name="left" size={18} /></button>}
    {Array.from({ length: 7 }, (_, i) => monday + i).map((d) => {
      const s = d > today ? 'future' : dayStatus(tracker, d);
      return <button key={d} disabled={d > today || d < first} aria-pressed={d === day}
        aria-label={`${weekdayName(d)} ${formatDay(d)}${d > today ? '' : `, ${STATUS[s as DayStatus]}`}`} onClick={() => move(d)}>
        <i>{DOW[weekday(d)]}</i><b>{toYmd(d).d}</b>
        <span>{s === 'full' ? <Icon name="check" size={15} weight={3.4} /> : <em className={d === today ? 'now' : s === 'future' || s === 'none' ? '' : missingOf(tracker, d).length ? 'gap' : ''} />}</span></button>;
    })}
    {!phone && <button className="arrow" aria-label="Další týden" disabled={monday + 7 > today} onClick={() => move(day + 7)}><Icon name="right" size={18} /></button>}
  </nav>;

  return <div className="day" {...byDay}>
    {phone ? <><Head title={title} sub={sub}>{avatar}</Head>{strip}</> : <div className="dayhead"><div><h1>{title}</h1><p className="muted">{sub}</p></div>{strip}</div>}
    <div key={day} className={`sides ${side}`}>
      {usable && <Numbers tracker={tracker} day={day} today={today} auto={auto} phone={phone} />}
      {usable && !phone && <section className="card quiz" aria-label="Jak ti dnes bylo"><Answers tracker={tracker} day={day} today={today} auto={auto} /></section>}
      {usable && phone && <button className={`cta ${left || !asked.length ? '' : 'done'}`} onClick={() => go('otazky')}>
        {!asked.length ? <><span><b>Poznámky ke dni</b></span><Icon name="right" /></>
          : left ? <><span><b>{now ? 'Jak ti dnes bylo?' : 'Jak ti ten den bylo?'}</b><small>{left === asked.length ? `${asked.length} ${asked.length < 5 ? 'otázky' : 'otázek'}, stačí klepat` : `Zbývá ${left} z ${asked.length} otázek`}</small></span><Icon name="right" weight={2.6} /></>
            : <><Icon name="done" size={22} weight={2.4} /><span>Otázky hotové, {asked.length} z {asked.length}</span><small>Upravit</small></>}
      </button>}
      {!usable && <p className="notice bad">{row ? 'Tohle datum je v tabulce víckrát, takže do něj nezapisuji. Nech ho tam jen jednou.' : now ? 'Dnešek v tabulce zatím není. Jakmile kouč přidá další týden, půjde vyplnit.' : 'Tenhle den v tabulce není.'}</p>}
      {!now && phone && <button className="btn plain" onClick={() => move(today)}>Zpět na dnešek</button>}
    </div>
    {others.length > 0 && <button className="todo" onClick={() => { move(others[0].day); scrollTo(0, 0); }}><Icon name="bell" />
      <span><b>{upper(AT[weekday(others[0].day)])} {others[0].missing.length > 1 ? 'chybí' : 'chybí'} {list(others[0].missing)}</b><small>{longDay(others[0].day)}{others.length > 1 ? `, a ještě ${others.length - 1} ${others.length === 2 ? 'další den' : others.length < 6 ? 'další dny' : 'dalších dní'} v kalendáři` : ''}</small></span><Icon name="right" size={18} /></button>}
    {open && <Sheet close={() => history.length > 1 ? history.back() : go()}><Answers tracker={tracker} day={day} today={today} auto={auto} close={() => go()} /></Sheet>}
  </div>;
}

function Sheet({ close, children }: { close: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);
  return <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}><section className="quiz sheet" role="dialog" aria-modal="true" aria-label="Jak ti dnes bylo">{children}</section></div>;
}

/** "výkon, regenerace a 2 další" */
export function list(ids: FieldId[]) {
  const names = ids.map((id) => FIELDS[id].label.toLowerCase());
  if (names.length > 3) return `${names.slice(0, 2).join(', ')} a ${names.length - 2} další${names.length > 6 ? 'ch' : ''}`;
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} a ${names.at(-1)}` : names[0];
}
