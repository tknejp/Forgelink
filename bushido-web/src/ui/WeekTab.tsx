import { useState } from 'react';
import { type Day, formatWeek, mondayOf } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { goalShare, goalState, weekOf, weeksOf } from '../core/stats';
import { NUTRITION, parseNumber, type Tracker } from '../core/tracker';
import { Feelings } from './Feelings';
import { goalText, num, signed, withUnit } from './format';
import { Icon } from './Icon';
import { Head } from './parts';
import { useSwipe } from './useSwipe';
import { WeightChart } from './WeightChart';

const IDS: FieldId[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];

export function WeekTab({ tracker, today }: { tracker: Tracker; today: Day }) {
  const current = mondayOf(today);
  // Early in the week the finished one says more.
  const [monday, setMonday] = useState((weekOf(tracker, current).count.kcal ?? 0) >= 3 ? current : current - 7);
  const week = weekOf(tracker, monday), before = weekOf(tracker, monday - 7), all = weeksOf(tracker);
  const first = all[0]?.monday ?? monday;
  const w = week.avg.weight, change = w !== undefined && before.avg.weight !== undefined ? w - before.avg.weight : null;
  const shown = IDS.filter((id) => week.avg[id] !== undefined);
  const swipe = useSwipe((by) => { const to = monday + by * 7; if (to >= first && to <= current) setMonday(to); });
  return <div className="week" {...swipe}>
    <Head title={monday === current ? 'Tento týden' : monday === current - 7 ? 'Minulý týden' : 'Týden'} sub={formatWeek(monday)}><div className="pair">
      <button className="square" aria-label="Předchozí týden" disabled={monday <= first} onClick={() => setMonday(monday - 7)}><Icon name="left" /></button>
      <button className="square" aria-label="Další týden" disabled={monday >= current} onClick={() => setMonday(monday + 7)}><Icon name="right" /></button></div></Head>
    <div className="two">
      <section className="card weight"><div><div><h2>Průměrná váha</h2><strong>{w === undefined ? '–' : withUnit('weight', w)}</strong></div>
        {change !== null && <p className="muted">proti týdnu předtím<b>{signed(change)}</b></p>}</div>
        <WeightChart weeks={all.filter((x) => x.monday <= monday).slice(-8)} /></section>
      <section className="card list averages"><h2>Průměr proti cíli</h2>
        {!shown.length && <p className="muted">V tomhle týdnu zatím nejsou žádná čísla.</p>}
        {shown.map((id) => {
          const g = week.goals[id], v = week.avg[id]!, share = goalShare(v, g), unit = id === 'kcal' || !FIELDS[id].unit ? '' : `\u00a0${FIELDS[id].unit}`;
          return <div key={id}><span><b>{FIELDS[id].label}</b><small>Ø {num(id, v)}{goalText(id, g) ? ` / ${goalText(id, g)}` : ''}{unit}</small></span>
            {share !== null && <span className="minis" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => {
              const r = tracker.days.get(monday + i), x = !r || (r.mislabeled && NUTRITION.includes(id)) ? null : parseNumber(r.cells[id]?.value), p = goalShare(x, g);
              return <i key={i} className={p === null ? '' : goalState(id, x, g) === 'ok' ? 'ok' : 'off'} style={{ height: p === null ? 4 : Math.max(4, Math.min(27, p * 0.21)) }} />;
            })}</span>}
            {share !== null && <em className={goalState(id, v, g) === 'ok' ? 'ok' : 'warn'}>{share} %</em>}</div>;
        })}
      </section>
      <Feelings tracker={tracker} first={monday} title="Jak ti bylo" />
    </div>
  </div>;
}
