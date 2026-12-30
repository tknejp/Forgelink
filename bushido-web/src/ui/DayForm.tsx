import { useState } from 'react';
import type { Day } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { goalState, missingOf } from '../core/stats';
import { hasValue, NUTRITION, parseNumber, type Tracker } from '../core/tracker';
import { ChoicePanel, ChoiceTile, Text } from './Choice';
import { goalText } from './format';
import { Icon } from './Icon';
import { NumberField } from './NumberField';
import { SaveProblem, SaveState } from './SaveState';
import type { Autosave } from './useAutosave';

/** Inputs by what they are about; the first of each group is its main number. */
const GROUPS: { title: string; ids: FieldId[] }[] = [
  { title: 'Ráno', ids: ['weight', 'sleep', 'recovery', 'menstruation'] },
  { title: 'Jídlo a pití', ids: ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'hunger', 'hydration'] },
  { title: 'Pohyb a zátěž', ids: ['steps', 'training', 'performance', 'stress'] },
  { title: 'Poznámka pro kouče', ids: ['notes'] },
];

/** Everything about one day, open for filling in. What Forgelink fills in shows up here too. */
export function DayForm({ tracker, day, today, auto }: { tracker: Tracker; day: Day; today: Day; auto: Autosave }) {
  const [open, setOpen] = useState<FieldId | null>(null);
  const row = tracker.days.get(day)!;
  const draft = auto.draft(day);
  const text = (id: FieldId) => String(draft[id] ?? row.cells[id]?.value ?? '');
  const missing = missingOf(tracker, day);
  const isChoice = (id: FieldId) => !row.cells[id]!.formula && !!tracker.options[id]?.length;

  return <>
    {row.mislabeled && <p className="notice bad">Kalorie a makra nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám a nejdou odsud upravit.</p>}
    {GROUPS.map(({ title, ids: all }) => {
      const ids = all.filter((id) => row.cells[id]);
      if (!ids.length) return null;
      const done = ids.some((id) => hasValue(row, id)) && !ids.some((id) => missing.includes(id));
      const choices = ids.filter(isChoice);
      const pick = (id: FieldId, value: string) => {
        const first = !text(id);
        auto.set(day, id, value);
        // Filling in goes on by itself within the group; a correction just closes.
        setOpen(first ? choices.find((x) => x !== id && !text(x)) ?? null : null);
      };
      return (
        <section className="plate group" key={title}>
          <div className="row"><h2>{title}{done && title !== 'Poznámka pro kouče' && <Icon name="check" size={20} weight={3.5} />}</h2><SaveState state={auto.state(day, ids)} /></div>
          <SaveProblem auto={auto} day={day} ids={ids} />
          <div className="fields">
            {ids.map((id) => {
              const cell = row.cells[id]!;
              if (FIELDS[id].kind === 'number') {
                const value = draft[id] === undefined ? cell.value : draft[id]!;
                const v = parseNumber(value), goal = row.goals[id];
                const s = row.mislabeled ? null : goalState(id, v, goal);
                // Too little is a miss only once the day is over.
                const tone = s === 'ok' ? 'ok' : s === 'high' || (s === 'low' && day < today) ? 'off' : '';
                return <NumberField key={id} id={id} value={value} tone={tone} main={id === all[0]} goal={goalText(id, goal)} share={v === null || !goal ? 0 : v / goal.min}
                  missing={day < today && missing.includes(id) && v === null} locked={cell.formula || (!!row.mislabeled && NUTRITION.includes(id))} commit={(x) => auto.set(day, id, x)} />;
              }
              if (isChoice(id)) {
                return [
                  <ChoiceTile key={id} id={id} options={tracker.options[id]!} value={text(id)} open={open === id} missing={day < today && missing.includes(id)} toggle={() => setOpen(open === id ? null : id)} />,
                  open === id && <ChoicePanel key={`${id}-options`} id={id} options={tracker.options[id]!} value={text(id)} before={hasValue(tracker.days.get(day - 1), id) ? String(tracker.days.get(day - 1)!.cells[id]!.value) : null}
                    beforeText={day === today ? 'včera' : 'den předtím'} pick={(v) => pick(id, v)} />,
                ];
              }
              if (tracker.options[id] === null) {
                return <label key={id} className="check wide"><input type="checkbox" disabled={cell.formula} checked={draft[id] !== undefined ? draft[id] === true : cell.value === true} onChange={(e) => auto.set(day, id, e.target.checked)} />{FIELDS[id].label}</label>;
              }
              return cell.formula ? null : <Text key={id} id={id} value={text(id)} commit={(v) => auto.set(day, id, v)} />;
            })}
          </div>
        </section>
      );
    })}
  </>;
}
