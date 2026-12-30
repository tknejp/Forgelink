import { useState } from 'react';
import { type Day, formatWeek, mondayOf } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { goalState, goalZone, weekOf, weeksOf } from '../core/stats';
import type { Tracker } from '../core/tracker';
import { Chips, DayBars } from './DayBars';
import { Feelings } from './Feelings';
import { goalText, num, signed, withUnit } from './format';
import { Icon } from './Icon';
import { TrendChart } from './TrendChart';
import { useSwipe } from './useSwipe';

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
  const swipe = useSwipe((by) => { const to = monday + by * 7; if (to >= first && to <= current) setMonday(to); });
  return <>
    <div className="weekpage" {...swipe}>
    <div className="hello"><div><h1>{monday === current ? 'Tento týden' : monday === current - 7 ? 'Minulý týden' : 'Týden'}</h1><span className="muted">{formatWeek(monday)}</span></div>
      <div className="row"><button className="square" aria-label="Předchozí týden" disabled={monday <= first} onClick={() => setMonday(monday - 7)}><Icon name="left" /></button>
        <button className="square" aria-label="Další týden" disabled={monday >= current} onClick={() => setMonday(monday + 7)}><Icon name="right" /></button></div></div>
    {w !== undefined && <section className="weight"><div><h2>Průměrná váha</h2><p><b>{num('weight', w)}</b> kg</p>
      {change !== null && <span>{Math.abs(change) < 0.05 ? 'stejně jako týden předtím' : `o ${num('weight', Math.abs(change))} kg ${change < 0 ? 'méně' : 'více'} než týden předtím`}</span>}</div>
      {trend.length > 2 && <svg role="img" aria-label={`Týdenní průměry: ${trend.map((v) => num('weight', v)).join(', ')} kg`} width="104" height="76" viewBox="0 0 104 76"><polyline points={pts.map((p) => p.join(',')).join(' ')} /><circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="7" /></svg>}</section>}
    <DayBars tracker={tracker} monday={monday} today={today} ids={shown} />
    <section className="plate">
      <div className="row"><h2>Průměry a cíle</h2><span className="muted zonekey"><i />v cíli</span></div>
      {!shown.length && <p className="muted">V tomhle týdnu zatím nejsou žádná čísla.</p>}
      {shown.map((id) => {
        const v = week.avg[id]!, g = week.goals[id], goal = goalText(id, g);
        const at = (x: number) => Math.min(100, (x / g!.max) * (100 / 1.3));
        const state = goalState(id, v, g);
        const [from, to] = goal ? goalZone(g!) : [0, 0];
        return <div className="gauge" key={id}><div><span>{FIELDS[id].label}</span><b className={state === 'ok' ? 'met' : ''}>{state === 'ok' && <Icon name="check" size={17} weight={3.5} />}{num(id, v)}</b>{goal && <i>cíl {goal} {FIELDS[id].unit}</i>}</div>
          {goal && <div className="track"><div className={state === 'ok' ? 'ok' : 'off'} style={{ width: `${at(v)}%` }} /><span style={{ left: `${at(from)}%`, width: `${at(to) - at(from)}%` }} /></div>}
          {state && state !== 'ok' && <em>{state === 'low' ? `pod cílem o ${withUnit(id, g!.min - v)}` : `nad cílem o ${withUnit(id, v - g!.max)}`}</em>}</div>;
      })}
    </section>
    <Feelings tracker={tracker} first={monday} title="Jak ti bylo" />
    <Trend tracker={tracker} monday={monday} />
    </div>
  </>;
}

const TREND: FieldId[] = ['weight', ...IDS];

function Trend({ tracker, monday }: { tracker: Tracker; monday: Day }) {
  const [id, setId] = useState<FieldId>('weight');
  const weeks = weeksOf(tracker).filter((w) => w.monday <= monday).slice(-8);
  const ids = TREND.filter((x) => weeks.filter((w) => w.avg[x] !== undefined).length > 1);
  if (!ids.length) return null;
  const on = ids.includes(id) ? id : ids[0];
  const known = weeks.filter((w) => w.avg[on] !== undefined);
  const change = known.at(-1)!.avg[on]! - known[0].avg[on]!;
  const span = (known.at(-1)!.monday - known[0].monday) / 7;
  return <section className="plate">
    <h2>Dlouhodobý trend</h2>
    <Chips ids={ids} value={on} pick={setId} label="Co zobrazit v trendu" />
    <p className="read"><b>{signed(change, on)}</b> za {span} {span === 1 ? 'týden' : span < 5 ? 'týdny' : 'týdnů'}</p>
    <TrendChart key={on} weeks={weeks} id={on} />
    <div className="key"><span><i className="line" />Týdenní průměr</span>{known.some((w) => w.goals[on]) && <span><i className="dash" />Cíl</span>}</div>
  </section>;
}
