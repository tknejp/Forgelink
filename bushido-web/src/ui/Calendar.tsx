import { useState } from 'react';
import { type Day, fromYmd, toYmd, weekday, formatDay } from '../core/dates';
import { dayStatus, type DayStatus } from '../core/stats';
import type { Tracker } from '../core/tracker';
import { Icon } from './Icon';

const MONTHS = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
const TEXT: Record<DayStatus, string> = { full: 'vyplněno', partial: 'něco chybí', few: 'většina chybí', empty: 'prázdné', none: 'není v tabulce' };

interface Props { tracker: Tracker; today: Day; selected: Day; onSelect: (d: Day) => void }

export function Calendar({ tracker, today, selected, onSelect }: Props) {
  const [at, setAt] = useState(() => { const { y, m } = toYmd(selected); return { y, m }; });
  const first = fromYmd(at.y, at.m, 1);
  const next = at.m === 12 ? fromYmd(at.y + 1, 1, 1) : fromYmd(at.y, at.m + 1, 1);
  const move = (by: number) => { const { y, m } = toYmd(by < 0 ? first - 1 : next); setAt({ y, m }); };

  return (
    <section>
      <div className="hello"><h1>{MONTHS[at.m - 1]} <small>{at.y}</small></h1><div className="row">
        <button className="square" aria-label="Předchozí měsíc" onClick={() => move(-1)}><Icon name="left" /></button>
        <button className="square" aria-label="Další měsíc" disabled={next > today} onClick={() => move(1)}><Icon name="right" /></button>
      </div></div>
      <div className="grid">
        {['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map((d) => <span className="dow" key={d}>{d}</span>)}
        {Array.from({ length: next - first }, (_, i) => {
          const day = first + i;
          const status = dayStatus(tracker, day);
          return (
            <button key={day} disabled={day > today}
              className={`day ${day <= today ? status : 'future'}${day === today ? ' today' : ''}`}
              style={i === 0 ? { gridColumnStart: weekday(first) + 1 } : undefined}
              aria-pressed={day === selected}
              aria-label={`${formatDay(day)} ${day > today ? '' : TEXT[status]}`}
              onClick={() => onSelect(day)}>{i + 1}</button>
          );
        })}
      </div>
      <div className="legend"><span><i className="full" />Vyplněno</span><span><i className="partial" />Něco chybí</span><span><i className="few" />Většina chybí</span><span><i className="empty" />Prázdné</span></div>
      <p className="muted hint">Klepnutím den otevřeš.</p>
    </section>
  );
}
