import { useState } from 'react';
import { type Day, mondayOf } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { fulfilment, weekOf } from '../core/stats';
import type { Remap, Save } from './App';
import { Calendar } from './Calendar';
import { Columns, needsAttention } from './Columns';
import { DayEditor, type Draft } from './DayEditor';
import { goalText, num } from './format';

interface Props { client: Client; today: Day; save: Save; remap: Remap }

export function ClientHome({ client, today, save, remap }: Props) {
  const [day, setDay] = useState(today);
  const [columns, setColumns] = useState(false);
  // Unsaved entries survive a look at another day.
  const [drafts, setDrafts] = useState<Record<Day, Draft>>({});
  const { tracker } = client;

  if (!tracker.days.size) {
    return <main className="page"><p className="notice bad">V tabulce „{client.name}“ jsem nenašel žádnou část s datem a denními hodnotami. Zkontroluj, že je to správný soubor.</p></main>;
  }
  if (columns) return <Columns client={client} remap={remap} close={() => setColumns(false)} />;

  const pending = needsAttention(tracker.columns);
  return (
    <main className="page two home">
      <div>
        {pending > 0 && (
          <button className="notice ask" onClick={() => setColumns(true)}>
            <b>{pending === 1 ? 'Jeden sloupec potřebuje' : 'Sloupce, které potřebují'} tvoje potvrzení{pending > 1 ? `: ${pending}` : ''}</b>
            <span>Zkontrolovat sloupce ›</span>
          </button>
        )}
        <Calendar tracker={tracker} today={today} selected={day} onSelect={setDay} />
      </div>
      <DayEditor key={day} client={client} day={day} today={today} save={save}
        draft={drafts[day] ?? {}} setDraft={(d) => setDrafts((all) => ({ ...all, [day]: d }))} />
      <div>
        <WeekCard client={client} monday={mondayOf(day)} />
        <button className="link" onClick={() => setColumns(true)}>Sloupce v mojí tabulce</button>
      </div>
    </main>
  );
}

function WeekCard({ client, monday }: { client: Client; monday: Day }) {
  const week = weekOf(client.tracker, monday);
  const ids: FieldId[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];
  const shown = ids.filter((id) => week.avg[id] !== undefined);
  if (!shown.length) return null;
  return (
    <section className="card">
      <h2>Průměr týdne</h2>
      {shown.map((id) => {
        const f = fulfilment(week, id);
        const goal = goalText(id, week.goals[id]);
        return (
          <div className="meter" key={id}>
            <span>{FIELDS[id].label}</span>
            <span className="value"><b>{num(id, week.avg[id]!)}</b>{goal && <i> z {goal}{FIELDS[id].unit ? ` ${FIELDS[id].unit}` : ''}</i>}</span>
            {f !== null && <div className="bar"><div style={{ width: `${Math.min(100, f * 100)}%` }} /></div>}
          </div>
        );
      })}
    </section>
  );
}
