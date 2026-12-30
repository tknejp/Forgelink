import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FIELDS, type FieldId } from '../core/fields';
import { type Cell, parseNumber } from '../core/tracker';
import { num } from './format';
import { Icon } from './Icon';
import { useField } from './useField';

const asText = (v: Cell) => {
  const n = parseNumber(v);
  return n === null ? String(v ?? '') : String(Math.round(n * 10) / 10).replace('.', ',');
};

interface FieldProps { id: FieldId; value: Cell; tone: string; main: boolean; goal: string | null; share: number; missing: boolean; locked: boolean; commit: (v: number | '') => void }

export function NumberField({ id, value, tone, main, goal, share, missing, locked, commit }: FieldProps) {
  const f = FIELDS[id], [lo, hi] = f.range!;
  const [wrong, setWrong] = useState<string | null>(null);
  const field = useField((t) => {
    const n = parseNumber(t.trim());
    if (t.trim() && (n === null || n < lo || n > hi)) { setWrong(t); return; }
    setWrong(null);
    if (t.trim() !== asText(value)) commit(t.trim() ? n! : '');
  });
  // The click that opened the field puts the caret down after focus, so it selects once more.
  const fresh = useRef(false);
  const v = parseNumber(value);
  const hint = `Zadej ${lo} až ${hi}`;
  return (
    <label data-field={id} className={`field${main ? ' wide' : ''}${missing ? ' gap' : ''}${wrong !== null ? ' wrong' : ''}`}>
      <span className="name">{f.label}{goal && <small>{tone === 'ok' && <Icon name="check" size={13} weight={4} />}cíl {goal}{f.unit === 'g' && ' g'}</small>}</span>
      <input inputMode="decimal" enterKeyHint="done" autoComplete="off" placeholder={missing ? 'Doplnit' : '–'} readOnly={locked} aria-invalid={wrong !== null}
        aria-label={`${f.label}${f.unit ? `, ${f.unit}` : ''}${goal ? `, cíl ${goal}` : ''}`}
        value={field.text ?? wrong ?? (v === null ? String(value ?? '') : num(id, v))}
        onFocus={(e) => { if (locked) return; fresh.current = true; flushSync(() => field.open(wrong ?? asText(value))); e.target.select(); }}
        onClick={(e) => { if (fresh.current) e.currentTarget.select(); fresh.current = false; }}
        onChange={(e) => { fresh.current = false; setWrong(null); field.type(e.target.value); }} onBlur={field.leave}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      {main && f.unit && <span className="unit">{f.unit}</span>}
      {wrong !== null && <em role="alert">{hint}</em>}
      {goal && <span className={`bar ${tone}`} aria-hidden="true"><span style={{ width: `${Math.min(100, share * 100)}%` }} /></span>}
    </label>
  );
}
