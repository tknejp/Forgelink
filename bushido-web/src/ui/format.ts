import { type Day, toYmd, weekdayName } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Goal } from '../core/tracker';

const nf = (digits: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: digits, minimumFractionDigits: digits, useGrouping: 'always' } as Intl.NumberFormatOptions);
const whole = nf(0);
const one = nf(1);

export const num = (id: FieldId, v: number) => (id === 'weight' ? one : whole).format(v);
export const unit = (id: FieldId) => FIELDS[id].unit ?? '';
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
const MONTHS = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
export const longDay = (d: Day) => { const { d: n, m } = toYmd(d); return `${n}. ${MONTHS[m - 1]}`; };
export const fullDay = (d: Day) => `${weekdayName(d)} ${longDay(d)}`;
export const initials = (name: string) => name.split(/[\s–-]+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
export const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
