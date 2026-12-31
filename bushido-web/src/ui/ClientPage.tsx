import { useState } from 'react';
import { type Day, formatDay, formatWeek, weekday } from '../core/dates';
import { SignedOut, signIn } from '../core/google';
import { FIELDS, type FieldId } from '../core/fields';
import { calendarLink, canUndo, checked, dueOf, planReview, type Review, undo } from '../core/review';
import { expenditure, goalState, type Week, weekOf, weeksOf } from '../core/stats';
import type { Remap, Save, Weeks } from './App';
import { ClientTable } from './ClientTable';
import { type Item, relative } from './CoachHome';
import { Columns } from './Columns';
import { Feelings } from './Feelings';
import { DOW, goalText, num, percent, signed, unit, withUnit } from './format';
import { href } from './hooks';
import { Icon } from './Icon';
import { NextWeek } from './NextWeek';
import { Avatar, Head, Problem } from './parts';
import { STEP, useWeekPlan, type WeekDraft } from './useWeekPlan';
import { WeightChart } from './WeightChart';

interface Props { item: Item; tab: string; today: Day; phone: boolean; save: Save; remap: Remap; weeks: Weeks; set: (r: Review) => void; next: Item | null }
const LONG = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];
const TABS: [string, string][] = [['kontrola', 'Kontrola'], ['tabulka', 'Tabulka'], ['tyden', 'Příští týden']];
const PHONE_TABS: [string, string][] = [['kontrola', 'Jak to šlo'], ['cile', 'Cíle'], ['tabulka', 'Tabulka']];

export const failure = (e: Error | null, retry?: () => void) => e && <Problem text={e.message} signIn={e instanceof SignedOut ? signIn : undefined} retry={retry} />;

export function ClientPage({ item, tab, today, phone, save, remap, weeks, set, next }: Props) {
  const { c, id, r, due } = item, { tracker } = c;
  const plan = useWeekPlan(c, today, weeks);
  if (tab === 'sloupce') return <Columns coach client={c} remap={remap} back={href('klient', id, 'tabulka')} />;

  const tabs = <nav className="switch ctabs" aria-label="Klient">{(phone ? PHONE_TABS : TABS).map(([to, label]) => <a key={to} href={href('klient', id, to)} aria-current={tab === to ? 'page' : undefined}>{label}</a>)}</nav>;
  const state = r && canUndo(r, today) ? 'zkontrolováno' : due === null ? 'bez dne kontroly' : relative(due, today).toLowerCase();
  const sub = r?.at ? `Naposledy zkontrolováno ${formatDay(r.at)}` : 'Zatím bez kontroly';
  const head = phone ? <><Head back={href()} title={c.name} sub={state} />{tabs}</>
    : <div className="clienthead"><Avatar name={c.name} size={46} /><div><h1>{c.name} <span className={`chip ${state === 'zkontrolováno' ? 'ok' : due === null ? 'none' : due < today ? 'late' : due === today ? 'now' : ''}`}>{state}</span></h1><p className="muted">{sub}</p></div>{tabs}</div>;
  if (!tracker.days.size) return <>{head}<p className="notice bad">V tabulce jsem nenašel denní hodnoty. Zkontroluj, že je to správný soubor.</p></>;
  if (tab === 'tabulka') return <>{head}<ClientTable client={c} today={today} save={save} /></>;
  if (tab === 'tyden') return <>{head}<NextWeek client={c} plan={plan} /></>;

  const goals = <section className="card goals" aria-label="Cíle na příští týden"><GoalsForm plan={plan} spend={expenditure(weeksOf(tracker), today)} />{!phone && <Finish item={item} plan={plan} today={today} set={set} next={next} />}</section>;
  if (phone) {
    return <>{head}<div className="column bottomed">{tab === 'cile' ? goals : <><Went item={item} today={today} /><CheckDay item={item} today={today} set={set} /></>}</div>
      <div className="bottom"><Finish item={item} plan={plan} today={today} set={set} next={next} /></div></>;
  }
  return <>{head}<div className="check"><div><Went item={item} today={today} /><CheckDay item={item} today={today} set={set} /></div>{goals}</div></>;
}

function Went({ item: { c, o }, today }: { item: Item; today: Day }) {
  const { tracker } = c, weeks = weeksOf(tracker).filter((w) => w.monday <= today);
  const notes = Array.from({ length: 7 }, (_, i) => today - i).flatMap((d) => { const v = tracker.days.get(d)?.cells.notes?.value; return v ? [{ d, v: String(v) }] : []; }).slice(0, 3);
  const facts: [string, string, boolean][] = [
    ['Odpovědi', o.asked ? `${o.asked - o.missing} ${[1, 5, 6].includes(o.asked) ? 'z' : 'ze'} ${o.asked} dní` : '–', o.missing >= 3],
    ['Kalorie', o.kcal === null ? '–' : `${percent(o.kcal)} cíle`, o.kcal !== null && Math.abs(o.kcal - 1) > 0.1],
    ['Ø váha', o.weight === null ? '–' : withUnit('weight', o.weight), false],
    ['Za týden', o.weightChange === null ? '–' : signed(o.weightChange), false],
  ];
  return <>
    <dl className="card facts">{facts.map(([l, v, bad]) => <div key={l}><dt>{l}</dt><dd className={bad ? 'warn' : ''}>{v}</dd></div>)}</dl>
    {notes.length > 0 && <div className="card said"><Icon name="note" /><div>{notes.map(({ d, v }) => <p key={d}>{v} <span className="muted">{DOW[weekday(d)]} {formatDay(d)}</span></p>)}</div></div>}
    <div className="halves"><section className="card"><h2>Vývoj váhy</h2><WeightChart weeks={weeks.slice(-8)} /></section><Feelings tracker={tracker} first={today - 7} title="Jak se cítí" /></div>
    <Averages weeks={weeks.slice(-4)} goals={weekOf(tracker, weeks.at(-1)?.monday ?? today)} />
  </>;
}

const TABLE: FieldId[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];
function Averages({ weeks, goals }: { weeks: Week[]; goals: Week }) {
  const ids = TABLE.filter((id) => weeks.some((w) => w.avg[id] !== undefined));
  if (!ids.length) return null;
  return <section className="card"><h2>Týdenní průměry</h2><div className="table bare"><table>
    <thead><tr><th scope="col">Týden</th><th scope="col">Váha</th>{ids.map((id) => <th scope="col" key={id}>{FIELDS[id].label}</th>)}</tr></thead>
    <tbody><tr className="goalrow"><th scope="row">Cíl</th><td />{ids.map((id) => <td key={id}>{goalText(id, goals.goals[id]) ?? ''}</td>)}</tr>
      {[...weeks].reverse().map((w) => <tr key={w.monday}><th scope="row">{formatWeek(w.monday)}</th><td>{w.avg.weight === undefined ? '–' : num('weight', w.avg.weight)}</td>
        {ids.map((id) => { const s = goalState(id, w.avg[id], w.goals[id]); return <td key={id} className={s && s !== 'ok' ? 'warn' : ''}>{w.avg[id] === undefined ? '–' : num(id, w.avg[id]!)}{s === 'high' ? ' ↑' : s === 'low' ? ' ↓' : ''}</td>; })}</tr>)}</tbody></table></div></section>;
}

function CheckDay({ item: { c, r }, today, set }: { item: Item; today: Day; set: (r: Review) => void }) {
  return <section className="card checkday"><h2>Den kontroly</h2><div role="group" aria-label="Den kontroly">{DOW.map((d, i) => <button key={d} aria-label={LONG[i]} aria-pressed={r?.weekday === i} onClick={() => { if (i !== r?.weekday) set(planReview(r, i, today)); }}>{d}</button>)}</div>
    {r && <a href={calendarLink(c.name, r, today)} target="_blank" rel="noreferrer"><Icon name="bell" size={18} />Připomínat v Kalendáři Google</a>}</section>;
}

export function GoalsForm({ plan, spend }: { plan: WeekDraft; spend: number | null }) {
  const { kcal, kcalBefore, now: current } = plan;
  const diff = kcal !== null && kcalBefore !== undefined && kcalBefore !== null ? Math.round(kcal - kcalBefore) : 0;
  const effect = kcal !== null && spend !== null ? (kcal - spend) / 1100 : null;
  return <>
    <div><h2>Cíle na příští týden</h2><p className="muted">{plan.shared ? 'Tabulka má jedny cíle pro všechny týdny, změna platí i pro tenhle.' : `${formatWeek(plan.monday)}, denně`}</p></div>
    {!plan.ids.length ? <p className="muted">Nad týdnem v tabulce není řádek s cíli, takže je nejde nastavit odsud.</p> : <div>
      {plan.ids.map((id) => { const now = current[id], moved = plan.text(id) !== String(now?.raw ?? ''); return <div className="goal" key={id}>
        <label htmlFor={`g-${id}`}><b>{FIELDS[id].label}</b><small className={plan.bad.includes(id) ? 'warn' : moved ? 'red' : ''}>{plan.bad.includes(id) ? 'Číslo nebo rozsah, třeba 30-35' : moved ? `teď ${goalText(id, now) ?? 'prázdné'} ${id === 'kcal' ? '' : unit(id)}` : 'beze změny'}</small></label>
        <button className="square" aria-label={`${FIELDS[id].label} ubrat`} onClick={() => plan.move(id, -STEP[id]!)}><Icon name="minus" size={18} /></button>
        <input id={`g-${id}`} inputMode={/^\d*$/.test(plan.text(id)) ? 'numeric' : 'text'} value={plan.text(id)} aria-invalid={plan.bad.includes(id)} onChange={(e) => plan.set(id, e.target.value)} />
        <button className="square" aria-label={`${FIELDS[id].label} přidat`} onClick={() => plan.move(id, STEP[id]!)}><Icon name="plus" size={18} /></button></div>; })}
    </div>}
    {kcal !== null && <dl className="total"><div><dt><b>Kalorie</b><small>{diff === 0 ? 'stejně jako teď' : `o ${num('kcal', Math.abs(diff))} ${diff > 0 ? 'víc' : 'méně'} než teď`}</small></dt><dd>{num('kcal', kcal)}</dd></div>
      <div><dt>Odhad výdeje</dt><dd>{spend === null ? 'málo dat' : withUnit('kcal', spend)}</dd></div>
      {effect !== null && <div><dt>S těmito cíli asi</dt><dd>{Math.abs(effect) < 0.05 ? 'drží váhu' : `${signed(effect)} za týden`}</dd></div>}</dl>}
  </>;
}

function Finish({ item: { r }, plan, today, set, next }: { item: Item; plan: WeekDraft; today: Day; set: (r: Review) => void; next: Item | null }) {
  const [saved, setSaved] = useState(false);
  const done = !!r && canUndo(r, today), writes = !plan.exists || plan.changed, busy = plan.state === 'saving';
  const finish = () => { if (r && !done) set(checked(r, today)); };
  const submit = async () => { if (writes) { if (!await plan.submit()) return; setSaved(true); } finish(); };
  const week = formatWeek(plan.monday);
  const tell = plan.made ? `Týden ${week} je v tabulce. ` : saved ? 'Cíle jsou uložené. ' : '';
  return <div className="finish">
    {!plan.exists && !busy && <p className="muted">Týden {week} v tabulce ještě není. Založí se s těmito cíli podle posledního týdne.</p>}
    {failure(plan.problem)}
    {(done || (saved && !writes)) && <div className="alldone"><Icon name="done" size={22} weight={2.4} /><p>{tell}{done && r ? `Další kontrola ${relative(dueOf(r), today).toLowerCase()}` : ''}</p>
      {plan.made && !writes && <button onClick={plan.undo}>Odebrat týden</button>}
      {done && <button onClick={() => set(undo(r!))}>Vrátit</button>}</div>}
    {(!done || writes) && <button className="btn red big" disabled={busy || plan.bad.length > 0 || (!r && !writes)} onClick={submit}><Icon name="check" weight={2.8} />
      {busy ? 'Ukládám do tabulky…' : `${!plan.exists ? 'Založit týden' : plan.changed ? 'Uložit cíle' : ''}${!r || done ? '' : writes ? ' a dokončit' : 'Dokončit beze změny cílů'}` || 'Beze změny'}</button>}
    {!done && r && writes && !busy && <button className="btn plain" onClick={finish}>Jen dokončit kontrolu</button>}
    {!r && <p className="muted">Vyber den kontroly a klient se ti pak sám ozve v seznamu.</p>}
    {done && !writes && next && <a className="btn red big" href={href('klient', next.id)}>Další: {next.c.name}<Icon name="right" weight={2.4} /></a>}
    {done && !writes && !next && <a className="btn" href={href()}>Dnešní kontroly jsou hotové</a>}
  </div>;
}
