import { useEffect, useRef } from 'react';
import { FIELDS, type FieldId, isRestDay, QUESTIONS, rank, rankColor, rankInk } from '../core/fields';
import { Icon } from './Icon';
import { useField } from './useField';

/** More of it is worse, so the bars grow towards the bad end. */
const RISING: FieldId[] = ['stress', 'hunger'];

interface TileProps { id: FieldId; options: string[]; value: string; open: boolean; missing: boolean; toggle: () => void }

export function ChoiceTile({ id, options, value, open, missing, toggle }: TileProps) {
  return (
    <button data-field={id} className={`choice${missing && !value ? ' gap' : ''}`} aria-expanded={open} onClick={toggle}>
      <span className="dot" style={value ? { background: rankColor(id, rank(options, value)) } : undefined} />
      <span><i>{FIELDS[id].label}</i><b className={value ? 'cap' : 'none'}>{value || (missing ? 'Doplnit' : 'Vybrat')}</b></span>
      <Icon name="down" size={16} weight={3} />
    </button>
  );
}

interface PanelProps { id: FieldId; options: string[]; value: string; before: string | null; beforeText: string; pick: (v: string) => void }

export function ChoicePanel({ id, options, value, before, beforeText, pick }: PanelProps) {
  const box = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);
  const rest = options.find(isRestDay);
  return (
    <div className="panel" ref={box}>
      <h3 ref={title} tabIndex={-1}>{QUESTIONS[id] ?? FIELDS[id].label}</h3>
      <div className="answers">
        {options.filter((o) => !isRestDay(o)).map((o) => {
          const r = rank(options, o);
          const bars = RISING.includes(id) ? (r ?? 0) + 1 : 5 - (r ?? 0);
          return (
            <button key={o} aria-pressed={value === o} onClick={() => pick(o)}>
              <span className="swatch" style={{ background: rankColor(id, r), color: rankInk(id, r) }}>
                {id === 'hydration' ? <Icon name="drop" size={26} /> : (
                  <svg aria-hidden="true" width="28" height="25" viewBox="0 0 33 30" fill="currentColor">
                    {[8, 13, 18, 24, 30].map((h, i) => <rect key={h} x={i * 7} y={30 - h} width="5" height={h} rx="1.5" opacity={i < bars ? 1 : 0.25} />)}
                  </svg>)}
              </span>
              <span className="cap">{o}</span>{before === o && <em>{beforeText}</em>}
            </button>
          );
        })}
      </div>
      {rest && <button className="outline gold" aria-pressed={value === rest} onClick={() => pick(rest)}>{rest}</button>}
    </div>
  );
}

/** Saves after a pause in typing, on leaving the field, and when the day changes. */
export function Text({ id, value, commit }: { id: FieldId; value: string; commit: (v: string) => void }) {
  const field = useField(commit, 1200);
  const note = id === 'notes';
  return <label className="textfield wide">{!note && FIELDS[id].label}<textarea rows={2} aria-label={note ? 'Poznámka pro kouče' : undefined} value={field.text ?? value} placeholder={note ? 'Cokoliv, co by měl vědět' : ''}
    onChange={(e) => field.type(e.target.value)} onBlur={field.leave} /></label>;
}
