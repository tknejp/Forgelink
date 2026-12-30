import type { Day } from '../core/dates';
import type { FieldId } from '../core/fields';
import { Icon } from './Icon';
import type { Autosave } from './useAutosave';

export const SaveState = ({ state }: { state: ReturnType<Autosave['state']> }) => (
  <span className="saving" role="status">{state === 'saving' ? 'Ukládám…' : state === 'saved' ? <><Icon name="check" size={16} weight={3.5} />Uloženo</> : null}</span>
);

export const SaveProblem = ({ auto, day, ids }: { auto: Autosave; day: Day; ids: FieldId[] }) =>
  auto.state(day, ids) !== 'failed' ? null
    : <p className="notice bad" role="alert">{auto.problem!.text} <button onClick={auto.retry}>Zkusit znovu</button></p>;
