import { useState } from 'react';
import { type Day, formatWeek, mondayOf } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { weekOf, weeksOf } from '../core/stats';
import type { Tracker } from '../core/tracker';
import { goalText, num } from './format';
import { Icon } from './Icon';

const IDS: FieldId[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];

export function WeekTab({ tracker, today }: { tracker: Tracker; today: Day }) {
  const current = mondayOf(today);
  // Early in the week the finished one says more.
  const [monday, setMonday] = useState((weekOf(tracker, current).count.kcal ?? 0) >= 3 ? current : current - 7);
  const week = weekOf(tracker, monday), before = weekOf(tracker, monday - 7);
  const first = weeksOf(tracker)[0]?.monday ?? monday;
  const w = week.avg.weight, change = w !== undefined && before.avg.weight !== undefined ? w - before.avg.weight : null;
  const trend = weeksOf(tracker).filter((x) => x.monday <= monday && x.avg.weight !== undefined).slice(-6).map((x) => x.avg.weight!);
  const [lo, hi] = [Math.min(...trend), Math.max(...trend)];
  const pts = trend.map((v, i) => [6 + (i * 90) / Math.max(1, trend.length - 1), 10 + ((hi - v) / (hi - lo || 1)) * 56]);
  const shown = IDS.filter((id) => week.avg[id] !== undefined);
  return <>
    <div className="hello"><div><h1>{monday === current ? 'Tento týden' : monday === current - 7 ? 'Minulý týden' : 'Týden'}</h1><span className="muted">{formatWeek(monday)}</span></div>
      <div className="row"><button className="square" aria-label="Předchozí týden" disabled={monday <= first} onClick={() => setMonday(monday - 7)}><Icon name="left" /></button>
        <button className="square" aria-label="Další týden" disabled={monday >= current} onClick={() => setMonday(monday + 7)}><Icon name="right" /></button></div></div>
    {w !== undefined && <section className="weight"><div><h2>Průměrná váha</h2><p><b>{num('weight', w)}</b> kg</p>
      {change !== null && <span>{Math.abs(change) < 0.05 ? 'stejně jako týden předtím' : `o ${num('weight', Math.abs(change))} kg ${change < 0 ? 'méně' : 'více'} než týden předtím`}</span>}</div>
      {trend.length > 2 && <svg role="img" aria-label={`Týdenní průměry: ${trend.map((v) => num('weight', v)).join(', ')} kg`} width="104" height="76" viewBox="0 0 104 76"><polyline points={pts.map((p) => p.join(',')).join(' ')} /><circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="7" /></svg>}</section>}
    <section className="plate">
      <div className="row"><h2>Jak se daří cíle</h2><span className="muted zonekey"><i />v cíli</span></div>
      {!shown.length && <p className="muted">V tomhle týdnu zatím nejsou žádná čísla.</p>}
      {shown.map((id) => {
        const v = week.avg[id]!, g = week.goals[id], goal = goalText(id, g);
        const at = (x: number) => Math.min(100, (x / g!.max) * (100 / 1.3));
        // One value as a goal means ±10 %; a range means the range.
        const [from, to] = goal ? (g!.min === g!.max ? [g!.min * 0.9, g!.min * 1.1] : [g!.min, g!.max]) : [0, 0];
        const off = goal ? (v < from ? 'pod cílem' : v > to ? 'nad cílem' : null) : null;
        return <div className="gauge" key={id}><div><span>{FIELDS[id].label}</span><b>{num(id, v)}</b>{goal && <i>cíl {goal} {FIELDS[id].unit}</i>}</div>
          {goal && <div className="track"><div className={off ? 'off' : ''} style={{ width: `${at(v)}%` }} /><span style={{ left: `${at(from)}%`, width: `${at(to) - at(from)}%` }} /></div>}
          {off && <em>{off} o {num(id, v < from ? g!.min - v : v - g!.max)} {FIELDS[id].unit}</em>}</div>;
      })}
    </section>
  </>;
}
