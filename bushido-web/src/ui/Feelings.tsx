import { type Day, formatDay, weekday } from '../core/dates';
import { FIELDS, isRestDay, rank, rankColor, rankInk } from '../core/fields';
import { FEELINGS } from '../core/stats';
import type { Tracker } from '../core/tracker';
import { DOW } from './format';

/** Seven days from `first`, each answer coloured from best to worst. */
export function Feelings({ tracker, first, title, notes = false }: { tracker: Tracker; first: Day; title: string; notes?: boolean }) {
  const range = Array.from({ length: 7 }, (_, i) => first + i);
  const ids = FEELINGS.filter((id) => range.some((d) => tracker.days.get(d)?.cells[id]));
  if (!ids.length) return null;
  const written = !notes ? [] : range.flatMap((d) => {
    const v = tracker.days.get(d)?.cells.notes?.value;
    return v ? [{ d, v: String(v) }] : [];
  });
  return (
    <section className="plate">
      <h2>{title}</h2>
      <div className="feel" role="table" aria-label={`${title}, ${formatDay(first)} až ${formatDay(first + 6)}`}>
        <div role="row"><span role="columnheader" aria-label="Otázka" />{range.map((d) => <i role="columnheader" key={d}>{DOW[weekday(d)]}</i>)}</div>
        {ids.map((id) => (
          <div role="row" key={id}><b role="rowheader">{FIELDS[id].label}</b>{range.map((d) => {
            const v = tracker.days.get(d)?.cells[id]?.value;
            const r = v ? rank(tracker.options[id] ?? [], v) : null;
            const name = `${formatDay(d)}: ${v ? String(v) : 'nevyplněno'}`;
            return <span role="cell" key={d} title={name} aria-label={name} className={v ? '' : 'none'} style={v ? { background: rankColor(id, r), color: rankInk(id, r) } : undefined}>
              {!v ? '–' : r !== null ? r + 1 : isRestDay(String(v)) ? '×' : '?'}</span>;
          })}</div>
        ))}
      </div>
      <p className="muted">1 nejlepší, 5 nejhorší volba v tabulce, × bez tréninku.</p>
      {written.map(({ d, v }) => <p key={d} className="note"><b>{formatDay(d)}</b> {v}</p>)}
    </section>
  );
}
