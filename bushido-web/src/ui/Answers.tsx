import { useEffect, useRef, useState } from 'react';
import type { Day } from '../core/dates';
import { FIELD_IDS, FIELDS, type FieldId, isRestDay, QUESTIONS, rank, rankColor, rankInk } from '../core/fields';
import { questionsOf } from '../core/stats';
import { hasValue, type Tracker } from '../core/tracker';
import { Icon } from './Icon';
import type { Autosave } from './useAutosave';

/** More of it is worse, so the bars grow towards the bad end. */
const RISING: FieldId[] = ['stress', 'hunger'];

/** The day's questions, answered right on the day's page. */
export function Answers({ tracker, day, today, auto }: { tracker: Tracker; day: Day; today: Day; auto: Autosave }) {
  const row = tracker.days.get(day)!;
  const draft = auto.draft(day);
  const [asked] = useState(() => questionsOf(tracker, day));
  const shown = (id: FieldId) => String(draft[id] ?? row.cells[id]?.value ?? '');
  const [step, setStep] = useState(() => { const i = asked.findIndex((id) => !shown(id)); return i < 0 ? asked.length : i; });
  const [single, setSingle] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) title.current?.focus({ preventScroll: true }); }, [step]);

  const go = (to: number, one = false) => { moved.current = true; setSingle(one); setStep(to); };
  const id = asked[step] as FieldId | undefined;
  const next = () => go(single ? asked.length : step + 1);
  const pick = (o: string) => { auto.set(day, id!, o); next(); };
  const state = auto.state(day);
  const status = <span className="saving" role="status">{state === 'saving' ? 'Ukládám…' : state === 'saved' ? <><Icon name="check" size={16} weight={3.5} />Uloženo</> : null}</span>;
  const failed = state === 'failed' && <p className="notice bad" role="alert">{auto.problem!.text} <button onClick={auto.retry}>Zkusit znovu</button></p>;

  if (id) {
    const options = tracker.options[id]!;
    const rest = options.find(isRestDay);
    const before = tracker.days.get(day - 1);
    const yesterday = hasValue(before, id) ? String(before!.cells[id]!.value) : null;
    return (
      <section className="hero asking">
        <div className="row"><div className="steps" role="img" aria-label={`Otázka ${step + 1} z ${asked.length}`}>
          {asked.map((q, i) => <svg key={q} width="26" height="20" viewBox="0 0 34 26"><path d="M1 0h21l11 13-11 13H1l11-13z" className={i === step ? 'now' : shown(q) ? 'past' : ''} /></svg>)}</div>{status}</div>
        <h2 ref={title} tabIndex={-1}>{QUESTIONS[id] ?? FIELDS[id].label}</h2>
        {failed}
        <div className="answers">
          {options.filter((o) => !isRestDay(o)).map((o) => {
            const r = rank(options, o);
            const bars = RISING.includes(id) ? (r ?? 0) + 1 : 5 - (r ?? 0);
            return (
              <button key={o} aria-pressed={shown(id) === o} onClick={() => pick(o)}>
                <span className="swatch" style={{ background: rankColor(id, r), color: rankInk(id, r) }}>
                  {id === 'hydration' ? <Icon name="drop" size={26} /> : (
                    <svg aria-hidden="true" width="28" height="25" viewBox="0 0 33 30" fill="currentColor">
                      {[8, 13, 18, 24, 30].map((h, i) => <rect key={h} x={i * 7} y={30 - h} width="5" height={h} rx="1.5" opacity={i < bars ? 1 : 0.25} />)}
                    </svg>)}
                </span>
                <span className="cap">{o}</span>{yesterday === o && <em>{day === today ? 'včera' : 'den předtím'}</em>}
              </button>
            );
          })}
        </div>
        <div className="row foot">
          <button className="quiet" disabled={step === 0 && !single} onClick={() => go(single ? asked.length : step - 1)}><Icon name="left" size={18} weight={3} />Zpět</button>
          {rest && <button className="outline gold" aria-pressed={shown(id) === rest} onClick={() => pick(rest)}>{rest}</button>}
          {!single && <button className="quiet" onClick={next}>{shown(id) ? 'Další' : 'Přeskočit'}<Icon name="right" size={18} weight={3} /></button>}
        </div>
      </section>
    );
  }

  const left = asked.filter((q) => !shown(q)).length;
  const editable = (f: FieldId) => row.cells[f] && !row.cells[f]!.formula && !asked.includes(f);
  const checks = FIELD_IDS.filter((f) => editable(f) && tracker.options[f] === null);
  const texts = (['training', 'menstruation', 'notes'] as const).filter((f) => editable(f) && !checks.includes(f));
  return (
    <section className={`hero ${left ? '' : 'done'}`}>
      <div className="row"><h2 ref={title} tabIndex={-1}>{asked.length ? (left ? `Vyplněno ${asked.length - left} z ${asked.length}` : 'Odpovědi hotové') : 'Poznámky ke dni'}</h2>{status}</div>
      {failed}
      {asked.length > 0 && <div className="given">{asked.map((q, i) => {
        const v = shown(q);
        return <button key={q} onClick={() => go(i, true)} aria-label={`${FIELDS[q].label}: ${v || 'chybí'}, změnit`}>
          <span className="dot" style={v ? { background: rankColor(q, rank(tracker.options[q]!, v)) } : undefined} /><span><i>{FIELDS[q].label}</i><b className="cap">{v || 'Doplnit'}</b></span></button>;
      })}</div>}
      {checks.map((f) => <label key={f} className="check"><input type="checkbox" checked={draft[f] !== undefined ? draft[f] === true : row.cells[f]!.value === true} onChange={(e) => auto.set(day, f, e.target.checked)} />{FIELDS[f].label}</label>)}
      {texts.map((f) => <Text key={f} label={f === 'notes' ? 'Poznámka pro kouče' : FIELDS[f].label} hint={f === 'notes' ? 'Cokoliv, co by měl vědět' : ''} value={shown(f)} commit={(v) => auto.set(day, f, v)} />)}
    </section>
  );
}

/** Saves after a pause in typing, on leaving the field, and when the day changes. */
function Text({ label, hint, value, commit }: { label: string; hint: string; value: string; commit: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const last = useRef({ text, commit });
  last.current = { text, commit };
  const flush = () => { if (last.current.text !== null) { last.current.commit(last.current.text); last.current.text = null; } };
  useEffect(() => {
    if (text === null) return;
    const t = setTimeout(flush, 1200);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => flush, []);
  return <label className="textfield">{label}<textarea rows={2} value={text ?? value} placeholder={hint} onChange={(e) => setText(e.target.value)} onBlur={flush} /></label>;
}
