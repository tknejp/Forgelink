import { useEffect, useRef, useState } from 'react';
import { formatDay, formatWeek } from '../core/dates';
import type { Week } from '../core/stats';
import { withUnit } from './format';

const H = 150, TOP = 26, BASE = 118;

/** Weekly weight averages. Drawn at its real width, so the text never scales. */
export function WeightChart({ weeks }: { weeks: Week[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(320);
  const [at, setAt] = useState<number | null>(null);
  const enough = weeks.filter((w) => w.avg.weight !== undefined).length > 1;
  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, [enough]);
  const pts = weeks.flatMap((w) => (w.avg.weight === undefined ? [] : [{ m: w.monday, v: w.avg.weight }]));
  if (!enough) return <p className="muted">Na vývoj váhy jsou potřeba aspoň dva týdny.</p>;
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v)), span = pts.at(-1)!.m - pts[0].m;
  const x = (m: number) => 8 + ((m - pts[0].m) / span) * (W - 16), y = (v: number) => TOP + ((hi - v) / Math.max(0.5, hi - lo)) * (BASE - TOP - 14);
  const line = pts.map((p) => `${x(p.m)},${y(p.v)}`).join(' ');
  const i = at ?? pts.length - 1, sel = pts[i], last = i === pts.length - 1;
  const move = (by: number) => setAt(Math.max(0, Math.min(pts.length - 1, i + by)));
  return (
    <div className="chart" ref={box}>
      <svg width={W} height={H} role="img" tabIndex={0} aria-label={`Průměrná váha po týdnech: ${pts.map((p) => `${formatWeek(p.m)} ${withUnit('weight', p.v)}`).join(', ')}`}
        onPointerMove={(e) => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; setAt(pts.reduce((b, p, j) => (Math.abs(x(p.m) - px) < Math.abs(x(pts[b].m) - px) ? j : b), 0)); }}
        onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (by) { e.preventDefault(); move(by); } }}>
        <path className="rule" d={`M8 ${BASE}H${W - 8}`} />
        <polygon points={`${x(pts[0].m)},${BASE} ${line} ${x(pts.at(-1)!.m)},${BASE}`} /><polyline points={line} />
        {at !== null && <path className="rule" d={`M${x(sel.m)} ${TOP - 6}V${BASE}`} />}
        {pts.map((p, j) => <circle key={p.m} cx={x(p.m)} cy={y(p.v)} r={j === i ? 5 : 2.5} />)}
        <text className="value" x={Math.max(26, Math.min(W - 4, x(sel.m)))} y={14} textAnchor={x(sel.m) > W - 60 ? 'end' : 'middle'}>{withUnit('weight', sel.v)}</text>
        <text x={8} y={H - 12}>{last || at === null ? formatDay(pts[0].m) : ''}</text>
        <text x={W - 8} y={H - 12} textAnchor="end">{at === null ? `týden od ${formatDay(pts.at(-1)!.m)}` : formatWeek(sel.m)}</text>
      </svg>
    </div>
  );
}
