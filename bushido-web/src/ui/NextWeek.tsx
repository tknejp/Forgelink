import { formatDay, formatWeek } from '../core/dates';
import { FIELDS } from '../core/fields';
import type { Client } from '../core/source';
import { failure } from './ClientPage';
import { DOW, num, unit } from './format';
import { Icon } from './Icon';
import type { WeekDraft } from './useWeekPlan';

export function NextWeek({ client, plan }: { client: Client; plan: WeekDraft }) {
  const week = formatWeek(plan.monday), busy = plan.state === 'saving';
  const columns = client.tracker.columns.filter((c) => c.role && c.role !== 'date' && c.role !== 'ignore' && !c.conflict);
  return <div className="stackup">
    <div className="split">
      <section className="card stacked"><div><h2>Denní cíle</h2><p className="muted">{plan.shared ? 'Tabulka má jedny cíle pro všechny týdny, změna platí i pro tenhle.' : `Týden ${week}`}</p></div>
        <div className="fields">{plan.ids.map((id) => <label key={id}>{FIELDS[id].label}{unit(id) && id !== 'kcal' ? ` (${unit(id)})` : ''}<input value={plan.text(id)} aria-invalid={plan.bad.includes(id)} onChange={(e) => plan.set(id, e.target.value)} /></label>)}
          {plan.kcal !== null && <div>Kalorie z maker<b>{num('kcal', plan.kcal)}</b></div>}</div></section>
      <section className="card stacked"><div><h2>Slovní cíle</h2><p className="muted">{plan.texts.length ? 'Klient je má v tabulce vedle čísel.' : 'V tabulce vedle slova „CÍLE“ žádné nejsou.'}</p></div>
        {plan.texts.map((_, i) => <input key={i} className="wide" aria-label={`Slovní cíl ${i + 1}`} value={plan.word(i)} onChange={(e) => plan.setWord(i, e.target.value)} />)}
        {failure(plan.problem)}
        {plan.exists && !plan.changed ? <div className="alldone"><Icon name="done" size={22} weight={2.4} /><span>Týden {week} je v tabulce.</span>{plan.made && <button disabled={busy} onClick={plan.undo}>Odebrat</button>}</div>
          : <button className="btn red big" disabled={busy || plan.bad.length > 0} onClick={plan.submit}>{busy ? 'Ukládám do tabulky…' : plan.exists ? 'Uložit cíle' : 'Vytvořit týden v tabulce'}</button>}</section>
    </div>
    <section className="card stacked"><div><h2>{plan.exists ? 'Týden v tabulce' : 'Náhled nového týdne'}</h2><p className="muted">{plan.exists ? 'Tyhle sloupce klient vyplňuje.' : 'Přibude pod posledním týdnem se stejnými sloupci, výběry i vzorci.'}</p></div>
      <div className="table preview"><table><thead><tr><th scope="col">Den</th>{columns.map((c) => <th scope="col" key={c.col}>{c.header}</th>)}</tr></thead>
        <tbody>{DOW.map((d, i) => <tr key={d}><th scope="row">{d} {formatDay(plan.monday + i)}</th>{columns.map((c) => <td key={c.col} />)}</tr>)}</tbody></table></div></section>
  </div>;
}
