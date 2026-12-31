import { type Day, formatDay, weekday } from '../core/dates';
import { FIELDS, isRestDay, rank, rankColor } from '../core/fields';
import { FEELINGS } from '../core/stats';
import type { Tracker } from '../core/tracker';
import { DOW } from './format';

/** Seven days from `first`, each answer coloured from best to worst. */
export function Feelings({ tracker, first, title }: { tracker: Tracker; first: Day; title: string }) {
  const range = Array.from({ length: 7 }, (_, i) => first + i);
  const ids = FEELINGS.filter((id) => range.some((d) => tracker.days.get(d)?.cells[id]));
  if (!ids.length) return null;
  return (
    <section className="card feel" role="table" aria-label={`${title}, ${formatDay(first)} až ${formatDay(first + 6)}`}>
      <div role="row"><h2 role="columnheader">{title}</h2>{range.map((d) => <i role="columnheader" key={d}>{DOW[weekday(d)]}</i>)}</div>
      {ids.map((id) => <div role="row" key={id}><span role="rowheader">{FIELDS[id].label}</span>{range.map((d) => {
        const v = tracker.days.get(d)?.cells[id]?.value, name = `${formatDay(d)}: ${v ? String(v) : 'nevyplněno'}`;
        return <b role="cell" key={d} title={name} aria-label={name} className={!v ? 'none' : isRestDay(String(v)) ? 'rest' : ''} style={v && !isRestDay(String(v)) ? { background: rankColor(id, rank(tracker.options[id] ?? [], v)) } : undefined} />;
      })}</div>)}
    </section>
  );
}
