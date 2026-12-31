import { useEffect, useRef, useState } from 'react';
import type { Day } from '../core/dates';
import { FIELD_IDS, FIELDS, type FieldId, isRestDay, QUESTIONS, rank, rankColor, rankInk } from '../core/fields';
import { questionsOf } from '../core/stats';
import { hasValue, type Tracker } from '../core/tracker';
import { upper } from './format';
import { Icon } from './Icon';
import { SaveProblem, SaveState } from './parts';
import type { Autosave } from './useAutosave';
import { useField } from './useField';

/** More of it is worse, so the bars grow towards the bad end. */
const RISING: FieldId[] = ['stress', 'hunger'];

/** The day's questions one by one, then a summary. `close` is there when it opens over the day. */
export function Answers({ tracker, day, today, auto, close }: { tracker: Tracker; day: Day; today: Day; auto: Autosave; close?: () => void }) {
  const row = tracker.days.get(day)!;
  const draft = auto.draft(day);
  const [asked] = useState(() => questionsOf(tracker, day));
  const shown = (id: FieldId) => String(draft[id] ?? row.cells[id]?.value ?? '');
  const [step, setStep] = useState(() => { const i = asked.findIndex((id) => !shown(id)); return i < 0 ? asked.length : i; });
  const [single, setSingle] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(!!close);
  useEffect(() => { if (moved.current) title.current?.focus({ preventScroll: true }); }, [step]);

  const to = (n: number, one = false) => { moved.current = true; setSingle(one); setStep(n); };
  const id = asked[step] as FieldId | undefined;
  const next = () => to(single ? asked.length : step + 1);
  const pick = (o: string) => { auto.set(day, id!, o); next(); };
  const mine = FIELD_IDS.filter((f) => FIELDS[f].kind !== 'number');
  const left = asked.filter((q) => !shown(q)).length;

  const top = <>
    <div className="title"><span className="muted">{id ? `Otázka ${step + 1} z ${asked.length}` : asked.length ? 'Shrnutí' : ''}</span><SaveState state={auto.state(day, mine)} />
      {close && <button className="square" aria-label="Zavřít otázky" onClick={close}><Icon name="close" size={19} /></button>}</div>
    {asked.length > 0 && <div className="steps">{asked.map((q, i) => <button key={q} aria-label={`${FIELDS[q].label}${shown(q) ? ', vyplněno' : ''}`} aria-current={i === step ? 'step' : undefined} className={i === step ? 'now' : shown(q) ? 'past' : ''} onClick={() => to(i)}>
      <svg aria-hidden="true" width="30" height="23" viewBox="0 0 34 26"><path d="M1 0h21l11 13-11 13H1l11-13z" /></svg></button>)}</div>}
  </>;
  const failed = <SaveProblem auto={auto} day={day} ids={mine} />;

  if (id) {
    const options = tracker.options[id]!;
    const rest = options.find(isRestDay);
    const before = tracker.days.get(day - 1);
    const yesterday = hasValue(before, id) ? String(before!.cells[id]!.value) : null;
    return <>
      {top}
      <h2 ref={title} tabIndex={-1}>{QUESTIONS[id] ?? FIELDS[id].label}</h2>
      {failed}
      <div className="answers">
        {options.filter((o) => !isRestDay(o)).map((o) => {
          const r = rank(options, o), bars = RISING.includes(id) ? (r ?? 0) + 1 : 5 - (r ?? 0);
          return <button key={o} aria-pressed={shown(id) === o} onClick={() => pick(o)}>
            <span className="swatch" style={{ background: rankColor(id, r), color: rankInk(id, r) }}>
              {id === 'hydration' ? <Icon name="drop" size={25} /> : <span className="bars">{[7, 11, 15, 19, 23].map((h, i) => <i key={h} style={{ height: h, opacity: i < bars ? 1 : 0.28 }} />)}</span>}
            </span><span>{upper(o)}</span>{yesterday === o && <em>{day === today ? 'včera' : 'den předtím'}</em>}</button>;
        })}
      </div>
      <div className="foot">
        <button className="btn" disabled={step === 0 && !single} onClick={() => to(single ? asked.length : step - 1)}><Icon name="left" size={18} />Zpět</button>
        {rest && <button className="btn line" aria-pressed={shown(id) === rest} onClick={() => pick(rest)}>{rest}</button>}
        <button className="btn" onClick={next}>{shown(id) ? 'Další' : 'Přeskočit'}<Icon name="right" size={18} /></button>
      </div>
    </>;
  }

  const editable = (f: FieldId) => row.cells[f] && !row.cells[f]!.formula && !asked.includes(f);
  const checks = FIELD_IDS.filter((f) => editable(f) && tracker.options[f] === null);
  const texts = (['training', 'menstruation', 'notes'] as const).filter((f) => editable(f) && !checks.includes(f));
  return <>
    {top}
    <h2 ref={title} tabIndex={-1}>{!asked.length ? 'Poznámky ke dni' : left ? `Odpovědi, ${asked.length - left} z ${asked.length}` : 'Odpovědi hotové'}</h2>
    {failed}
    <div className="card given">
      {asked.map((q, i) => { const v = shown(q); return <button key={q} onClick={() => to(i, true)} aria-label={`${FIELDS[q].label}: ${v || 'chybí'}, změnit`}>
        <span className="dot" style={v ? { background: rankColor(q, rank(tracker.options[q]!, v)), borderColor: 'transparent' } : undefined} /><span>{FIELDS[q].label}</span><b className={v ? '' : 'warn'}>{v ? upper(v) : 'Doplnit'}</b></button>; })}
      {checks.map((f) => <label key={f} className="check"><span>{FIELDS[f].label}</span><input type="checkbox" checked={draft[f] !== undefined ? draft[f] === true : row.cells[f]!.value === true} onChange={(e) => auto.set(day, f, e.target.checked)} /></label>)}
      {texts.map((f) => <Text key={f} label={f === 'notes' ? 'Poznámka pro kouče' : FIELDS[f].label} hint={f === 'notes' ? 'Cokoliv, co by měl vědět' : ''} value={shown(f)} commit={(v) => auto.set(day, f, v)} />)}
    </div>
    {close && <button className="btn red big" onClick={close}>Zpět na den</button>}
  </>;
}

/** Saves after a pause in typing, on leaving the field, and when the day changes. */
function Text({ label, hint, value, commit }: { label: string; hint: string; value: string; commit: (v: string) => void }) {
  const field = useField(commit, 1200);
  return <label className="textfield">{label}<textarea rows={2} value={field.text ?? value} placeholder={hint} onChange={(e) => field.type(e.target.value)} onBlur={field.leave} /></label>;
}
