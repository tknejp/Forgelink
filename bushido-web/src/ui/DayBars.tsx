import { useState } from 'react';
import { type Day, formatDay, weekday, weekdayName } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { goalState, goalZone, weekOf } from '../core/stats';
import { NUTRITION, parseNumber, type Tracker } from '../core/tracker';
import { DOW, goalText, num, withUnit } from './format';

const W = 320, H = 170, TOP = 20, BASE = 140;
const STATE = { ok: 'v cíli', low: 'pod cílem', high: 'nad cílem' };

export function Chips({ ids, value, pick, label }: { ids: FieldId[]; value: FieldId; pick: (id: FieldId) => void; label: string }) {
  return <div className="chips" role="group" aria-label={label}>{ids.map((id) => <button key={id} aria-pressed={id === value} onClick={() => pick(id)}>{FIELDS[id].label}</button>)}</div>;
}

/** One number through the days of a week, against its goal. */
export function DayBars({ tracker, monday, today, ids }: { tracker: Tracker; monday: Day; today: Day; ids: FieldId[] }) {
  const [wanted, setId] = useState<FieldId>('kcal');
  const [at, setAt] = useState<Day | null>(null);
  const id = ids.includes(wanted) ? wanted : ids[0];
  if (!id) return null;
  const goal = weekOf(tracker, monday).goals[id];
  const has = !!goalText(id, goal);
  const [lo, hi] = has ? goalZone(goal!) : [0, 0];
  const list = Array.from({ length: 7 }, (_, i) => {
    const day = monday + i, row = tracker.days.get(day);
    const v = !row || tracker.duplicates.has(day) || (row.mislabeled && NUTRITION.includes(id)) ? null : parseNumber(row.cells[id]?.value);
    const s = goalState(id, v, goal);
    return { day, v, s: s === 'low' && day >= today ? null : s };
  });
  const top = Math.max(hi, ...list.map((d) => d.v ?? 0)) * 1.05 || 1;
  const y = (v: number) => BASE - (v / top) * (BASE - TOP);
  const known = list.filter((d) => d.v !== null), met = known.filter((d) => d.s === 'ok').length;
  const sel = list.find((d) => d.day === at && d.v !== null);
  return (
    <section className="plate">
      <h2>Den po dni</h2>
      <Chips ids={ids} value={id} pick={(x) => { setId(x); setAt(null); }} label="Co zobrazit po dnech" />
      <p aria-live="polite" className="read">{sel
        ? <><b>{withUnit(id, sel.v!)}</b> <span className="cap">{weekdayName(sel.day)} {formatDay(sel.day)}</span>{sel.s && `, ${STATE[sel.s]}`}</>
        : has ? <><b>{met} z {known.length}</b> {known.length === 1 ? 'dne' : 'dnů'} v cíli {goalText(id, goal)} {FIELDS[id].unit}</> : <>Klepnutím na den uvidíš hodnotu.</>}</p>
      <div className="bars">
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {has && <rect className="zone" x="0" width={W} y={y(hi)} height={y(lo) - y(hi)} rx="4" />}
          <line className="rule" x1="0" x2={W} y1={BASE} y2={BASE} />
          {list.map(({ day, v, s }, i) => {
            const x = i * (W / 7) + 11, w = W / 7 - 22, h = v === null ? 0 : Math.max(3, BASE - y(v));
            return <g key={day} className={`${s === 'ok' ? 'ok' : s ? 'off' : 'open'}${sel && sel.day !== day ? ' dim' : ''}`}>
              {h > 0 && <path d={`M${x} ${BASE}v${-h + 4}q0-4 4-4h${w - 8}q4 0 4 4v${h - 4}z`} />}
              {h > 0 && (s === 'low' || s === 'high') && <text className="mark" x={x + w / 2} y={BASE - h - 5}>{s === 'low' ? '↓' : '↑'}</text>}
              <text x={x + w / 2} y={H - 10}>{DOW[weekday(day)]}</text></g>;
          })}
        </svg>
        {list.map(({ day, v, s }) => <button key={day} disabled={v === null} aria-pressed={sel?.day === day} onPointerEnter={(e) => { if (e.pointerType === 'mouse' && v !== null) setAt(day); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }}
          onClick={() => setAt(day)} aria-label={`${weekdayName(day)} ${formatDay(day)}: ${v === null ? 'chybí' : `${num(id, v)} ${FIELDS[id].unit ?? ''}`}${s ? `, ${STATE[s]}` : ''}`} />)}
      </div>
      {has && <div className="key"><span><i className="ok" />V cíli</span><span><i className="off" />Mimo cíl</span><span><i className="zone" />Cíl ±10 %</span></div>}
    </section>
  );
}
