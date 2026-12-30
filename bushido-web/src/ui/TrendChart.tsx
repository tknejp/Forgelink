import { useEffect, useState } from 'react';
import { formatDay, formatWeek } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Week } from '../core/stats';
import { withUnit } from './format';

const H = 200, T = 14, B = 28;

const PHONE = matchMedia('(max-width: 600px)');

/** Weekly averages of one number; the dashed line is the goal of each week. */
export function TrendChart({ weeks, id }: { weeks: Week[]; id: FieldId }) {
  // A phone gets a narrower drawing, so its labels are not scaled down.
  const [narrow, setNarrow] = useState(PHONE.matches);
  useEffect(() => {
    const f = () => setNarrow(PHONE.matches);
    PHONE.addEventListener('change', f);
    return () => PHONE.removeEventListener('change', f);
  }, []);
  const [W, L, R] = narrow ? [300, 48, 24] : [600, 60, 104];
  const [at, setAt] = useState<number | null>(null);
  const pts = weeks.flatMap((w) => (w.avg[id] === undefined ? [] : [{ m: w.monday, v: w.avg[id]!, g: w.goals[id] && w.goals[id]!.min > 0 ? (w.goals[id]!.min + w.goals[id]!.max) / 2 : null }]));
  if (pts.length < 2) return <p className="muted">Na trend je potřeba aspoň dva týdny s údaji.</p>;
  const goals = pts.filter((p) => p.g !== null);
  const all = [...pts.map((p) => p.v), ...goals.map((p) => p.g!)];
  const lo = Math.min(...all), hi = Math.max(...all);
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => (hi - lo) / s <= 3.5) ?? 10000;
  const min = Math.floor((lo - step / 5) / step) * step, max = Math.ceil((hi + step / 5) / step) * step;
  const span = pts.at(-1)!.m - pts[0].m;
  const x = (m: number) => L + ((m - pts[0].m) / span) * (W - L - R);
  const y = (v: number) => T + ((max - v) / (max - min)) * (H - T - B);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const last = pts.at(-1)!;
  const sel = at === null ? null : pts[at];
  const every = Math.ceil(pts.length / (narrow ? 3 : 5));

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0}
        aria-label={`${FIELDS[id].label}, týdenní průměry od ${formatDay(pts[0].m)} do ${formatDay(last.m + 6)}: z ${withUnit(id, pts[0].v)} na ${withUnit(id, last.v)}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setAt(pts.reduce((b, p, i) => (Math.abs(x(p.m) - px) < Math.abs(x(pts[b].m) - px) ? i : b), 0));
        }}
        onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (by) { e.preventDefault(); setAt((i) => Math.max(0, Math.min(pts.length - 1, (i ?? pts.length - 1) + by))); }
        }}>
        {ticks.map((t) => <g key={t}><line className="rule" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text x={L - 8} y={y(t) + 4} textAnchor="end">{t.toLocaleString('cs-CZ')}</text></g>)}
        {pts.map((p, i) => ((pts.length - 1 - i) % every === 0) && <text key={p.m} x={x(p.m)} y={H - 8} textAnchor="middle">{formatDay(p.m)}</text>)}
        {sel && <line className="cross" x1={x(sel.m)} x2={x(sel.m)} y1={T} y2={H - B} />}
        {goals.length > 1 && <polyline className="goal" points={goals.map((p) => `${x(p.m)},${y(p.g!)}`).join(' ')} />}
        <polyline points={pts.map((p) => `${x(p.m)},${y(p.v)}`).join(' ')} />
        <circle cx={x((sel ?? last).m)} cy={y((sel ?? last).v)} r={5} />
        {!sel && !narrow && <text className="end" x={x(last.m) + 10} y={y(last.v) + 4}>{withUnit(id, last.v)}</text>}
      </svg>
      {sel && <div className="tip" style={{ left: `${Math.max(14, Math.min(86, (x(sel.m) / W) * 100))}%` }}><b>{withUnit(id, sel.v)}</b><span>{formatWeek(sel.m)}</span></div>}
    </div>
  );
}
