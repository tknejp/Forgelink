import { FIELDS, type FieldId } from '../core/fields';
import type { Goal } from '../core/tracker';

const nf = (digits: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: digits, minimumFractionDigits: digits });
const whole = nf(0);
const one = nf(1);

export const num = (id: FieldId, v: number) => (id === 'weight' ? one : whole).format(v);
export const withUnit = (id: FieldId, v: number) => `${num(id, v)}${FIELDS[id].unit ? `\u00a0${FIELDS[id].unit}` : ''}`;
export const percent = (v: number) => `${whole.format(v * 100)}\u00a0%`;
export const signed = (v: number, id: FieldId = 'weight') => {
  const k = id === 'weight' ? 10 : 1;
  const r = Math.round(v * k) / k;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${withUnit(id, Math.abs(r))}`;
};
export const goalText = (id: FieldId, g: Goal | undefined) =>
  !g || Number.isNaN(g.min) ? null : g.min === g.max ? num(id, g.min) : `${num(id, g.min)}–${num(id, g.max)}`;
export const DOW = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
export const days = (n: number) => `${n} ${n === 1 ? 'den' : n < 5 ? 'dny' : 'dní'}`;
export const answers = (n: number) => `${n} ${n === 1 ? 'odpověď' : n < 5 ? 'odpovědi' : 'odpovědí'}`;
