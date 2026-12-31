import { useState } from 'react';
import { type Day, formatDay, fromYmd, toYmd, weekday, weekdayName } from '../core/dates';
import { dayShare, dayStatus, toFill } from '../core/stats';
import type { Tracker } from '../core/tracker';
import { list, STATUS } from './DayTab';
import { DOW, upper } from './format';
import { Icon } from './Icon';
import { Head } from './parts';

const MONTHS = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
interface Props { tracker: Tracker; today: Day; selected: Day; onSelect: (d: Day) => void }

export function Calendar({ tracker, today, selected, onSelect }: Props) {
  const [at, setAt] = useState(() => { const { y, m } = toYmd(selected); return { y, m }; });
  const first = fromYmd(at.y, at.m, 1);
  const next = at.m === 12 ? fromYmd(at.y + 1, 1, 1) : fromYmd(at.y, at.m + 1, 1);
  const move = (by: number) => { const { y, m } = toYmd(by < 0 ? first - 1 : next); setAt({ y, m }); };
  const month = Array.from({ length: next - first }, (_, i) => first + i);
  const past = month.filter((d) => d < today && dayStatus(tracker, d) !== 'none'), full = past.filter((d) => dayStatus(tracker, d) === 'full').length;
  const waiting = toFill(tracker, today, 14);
  return <>
    <Head title={`${MONTHS[at.m - 1]} ${at.y}`} sub={past.length ? `${full} z ${past.length} dní vyplněných` : 'Zatím nic k vyplnění'}><div className="pair">
      <button className="square" aria-label="Předchozí měsíc" onClick={() => move(-1)}><Icon name="left" /></button>
      <button className="square" aria-label="Další měsíc" disabled={next > today} onClick={() => move(1)}><Icon name="right" /></button></div></Head>
    <div className="two">
      <section aria-label="Dny v měsíci">
        <div className="month">
          {DOW.map((d) => <span key={d}>{d}</span>)}
          {month.map((day, i) => {
            const status = day > today ? 'future' : dayStatus(tracker, day);
            return <button key={day} disabled={day > today} className={`${status}${day === today ? ' today' : ''}`} style={i === 0 ? { gridColumnStart: weekday(first) + 1 } : undefined}
              aria-label={`${formatDay(day)}${status === 'future' ? '' : ` ${STATUS[status]}`}`} onClick={() => onSelect(day)}>
              <i style={{ height: `${status === 'future' ? 0 : Math.round(dayShare(tracker, day) * 100)}%` }} /><b>{i + 1}</b></button>;
          })}
        </div>
        <div className="legend"><span><i className="full" />Vyplněno</span><span><i className="partial" />Něco chybí</span><span><i className="few" />Většina chybí</span><span><i className="empty" />Prázdné</span></div>
      </section>
      <section className="card list"><h2>{waiting.length ? 'Čeká na doplnění' : 'Všechno máš doplněné'}</h2>
        {!waiting.length && <p className="muted">Za posledních 14 dní nic nechybí.</p>}
        {waiting.slice(0, 5).map((d) => <button key={d.day} onClick={() => onSelect(d.day)}><span><b>{upper(weekdayName(d.day))} {formatDay(d.day)}</b><small>{dayStatus(tracker, d.day) === 'empty' ? 'celý den' : list(d.missing)}</small></span><em>Doplnit<Icon name="right" size={16} weight={2.6} /></em></button>)}
      </section>
    </div>
  </>;
}
