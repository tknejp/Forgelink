import { useState } from 'react';
import { type Day, formatDay } from '../core/dates';
import { FIELD_IDS, FIELDS, type FieldId, isRestDay, QUESTIONS, rank, rankColor, rankInk } from '../core/fields';
import type { Client } from '../core/source';
import { questionsOf } from '../core/stats';
import { hasValue, type Patch, planDay } from '../core/tracker';
import type { Save } from './App';
import { Icon } from './Icon';

export type Draft = Partial<Record<FieldId, string | boolean>>;
interface Props { client: Client; day: Day; today: Day; save: Save; close: () => void; draft: Draft; setDraft: (d: Draft) => void }

/** More of it is worse, so the bars grow towards the bad end. */
const RISING: FieldId[] = ['stress', 'hunger'];

export function Flow({ client, day, today, save, close, draft, setDraft }: Props) {
  const { tracker } = client;
  const row = tracker.days.get(day)!;
  const [asked] = useState(() => questionsOf(tracker, day));
  const shown = (id: FieldId) => (draft[id] !== undefined ? String(draft[id]) : String(row.cells[id]?.value ?? ''));
  const [step, setStep] = useState(() => { const i = asked.findIndex((id) => !shown(id)); return i < 0 ? asked.length : i; });
  const [single, setSingle] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [problem, setProblem] = useState<string | null>(null);

  const id = asked[step] as FieldId | undefined;
  const next = () => { setStep(single ? asked.length : step + 1); setSingle(false); };
  const set = (f: FieldId, v: string | boolean) => { setDraft({ ...draft, [f]: v }); setState('idle'); setProblem(null); };
  const yesterday = id && hasValue(tracker.days.get(day - 1), id) ? String(tracker.days.get(day - 1)!.cells[id]!.value) : null;

  const patch: Patch = {};
  for (const f of FIELD_IDS) {
    const v = draft[f];
    if (v !== undefined && row.cells[f] && v !== (typeof v === 'boolean' ? row.cells[f]!.value === true : String(row.cells[f]!.value ?? ''))) patch[f] = v;
  }
  const dirty = Object.keys(patch).length > 0;
  const submit = async () => {
    setState('saving');
    setProblem(null);
    try {
      await save(client.source.id, (t) => planDay(t, day, patch));
      setDraft({});
      setState('saved');
    } catch (e) { setState('idle'); setProblem((e as Error).message); }
  };

  const head = (
    <header className="flowhead">
      {step > 0 && !single && asked.length > 0
        ? <button className="square" aria-label="Předchozí otázka" onClick={() => setStep(step - 1)}><Icon name="left" /></button>
        : <button className="square" aria-label="Zavřít" onClick={() => (single ? next() : close())}><Icon name="close" /></button>}
      <div aria-hidden="true">{asked.map((q, i) => <svg key={q} width="34" height="26" viewBox="0 0 34 26"><path d="M1 0h21l11 13-11 13H1l11-13z" className={i === step ? 'now' : i < step ? 'past' : ''} /></svg>)}</div>
      {id ? <span className="muted">{step + 1}/{asked.length}</span> : <button className="square" aria-label="Zavřít" onClick={close}><Icon name="close" /></button>}
    </header>
  );

  if (id) {
    const options = tracker.options[id]!;
    const rated = options.filter((o) => !isRestDay(o));
    const rest = options.find(isRestDay);
    return (
      <main className="phone flow">
        {head}
        {day !== today && <p className="muted">{formatDay(day, true)}</p>}
        <h1 key={id}>{QUESTIONS[id] ?? FIELDS[id].label}</h1>
        <div className="answers">
          {rated.map((o) => {
            const r = rank(options, o);
            const bars = RISING.includes(id) ? (r ?? 0) + 1 : 5 - (r ?? 0);
            return (
              <button key={o} aria-pressed={shown(id) === o} onClick={() => { set(id, o); next(); }}>
                <span className="swatch" style={{ background: rankColor(id, r), color: rankInk(id, r) }}>
                  {id === 'hydration' ? <Icon name="drop" size={32} /> : (
                    <svg aria-hidden="true" width="33" height="30" viewBox="0 0 33 30" fill="currentColor">
                      {[8, 13, 18, 24, 30].map((h, i) => <rect key={h} x={i * 7} y={30 - h} width="5" height={h} rx="1.5" opacity={i < bars ? 1 : 0.25} />)}
                    </svg>)}
                </span>
                <span className="cap">{o}</span>{yesterday === o && <em>{day === today ? 'včera' : 'den předtím'}</em>}
              </button>
            );
          })}
        </div>
        <div className="under">
          {rest && <button className="outline gold" aria-pressed={shown(id) === rest} onClick={() => { set(id, rest); next(); }}>{rest}</button>}
          <button className="quiet" onClick={next}>{shown(id) ? 'Nechat, jak je' : 'Přeskočit'}</button>
        </div>
      </main>
    );
  }

  const filled = asked.filter((q) => shown(q)).length;
  const checks = FIELD_IDS.filter((f) => row.cells[f] && !row.cells[f]!.formula && tracker.options[f] === null);
  const texts = (['training', 'menstruation', 'notes'] as const).filter((f) => row.cells[f] && !row.cells[f]!.formula && !checks.includes(f) && !asked.includes(f));
  return (
    <main className="phone flow">
      {head}
      <h1>{state === 'saved' && !dirty ? 'Uloženo' : filled === asked.length ? 'Všechno máš' : `Vyplněno ${filled} z ${asked.length}`}</h1>
      <p className="muted">{state === 'saved' && !dirty ? 'Kouč to uvidí ve své tabulce.' : `${formatDay(day, true)} · klepnutím odpověď změníš`}</p>
      <div className="paper-card list">
        {asked.map((q, i) => {
          const v = shown(q);
          return <button key={q} onClick={() => { setSingle(true); setStep(i); }}><i>{FIELDS[q].label}</i><b className="cap">{v || '–'}</b>
            {v && <span className="dot" style={{ background: rankColor(q, rank(tracker.options[q]!, v)) }} />}<Icon name="edit" size={17} /></button>;
        })}
      </div>
      {checks.map((f) => <label key={f} className="check"><input type="checkbox" checked={draft[f] !== undefined ? draft[f] === true : row.cells[f]!.value === true} onChange={(e) => set(f, e.target.checked)} />{FIELDS[f].label}</label>)}
      {texts.map((f) => <label key={f} className="textfield">{f === 'notes' ? 'Poznámka pro kouče' : FIELDS[f].label}
        <textarea rows={2} value={shown(f)} placeholder={f === 'notes' ? 'Cokoliv, co by měl vědět' : ''} onChange={(e) => set(f, e.target.value)} /></label>)}
      {problem && <p className="notice bad" role="alert">{problem}</p>}
      <div className="under">
        {dirty || state === 'saving'
          ? <button className="primary" disabled={state === 'saving'} onClick={submit}>{state === 'saving' ? 'Ukládám…' : 'Uložit den'}</button>
          : <button className="gold-fill" onClick={close}>{state === 'saved' && <Icon name="check" weight={3} />}Hotovo</button>}
      </div>
    </main>
  );
}
