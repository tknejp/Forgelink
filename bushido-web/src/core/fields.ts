export const FIELD_IDS = [
  'weight', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps',
  'hunger', 'hydration', 'sleep', 'stress', 'performance', 'recovery',
  'training', 'menstruation', 'notes',
] as const;
export type FieldId = (typeof FIELD_IDS)[number];
/** What a column can be assigned to. */
export type ColumnRole = FieldId | 'date' | 'ignore';

export type FieldKind = 'number' | 'feeling' | 'text';

export interface Field {
  label: string;
  unit?: string;
  kind: FieldKind;
  /** Header names recognised with certainty (normalized, see normalizeHeader). */
  names: string[];
  /** Used only when the client's sheet has no dropdown on the column. */
  options?: string[];
  /** Words left out of the option buttons, because the field title says them. */
  trim?: RegExp;
  /** Plausible range of a number. */
  range?: [number, number];
}

export const FIELDS: Record<FieldId, Field> = {
  weight: { label: 'Váha', unit: 'kg', kind: 'number', range: [30, 250], names: ['VAHA', 'HMOTNOST', 'TELESNA HMOTNOST', 'RANNI VAHA', 'VAHA RANO', 'WEIGHT'] },
  kcal: { label: 'Kalorie', unit: 'kcal', kind: 'number', range: [0, 20000], names: ['KCAL', 'KALORIE', 'ENERGIE', 'PRIJEM', 'PRIJEM KCAL', 'CALORIES'] },
  protein: { label: 'Bílkoviny', unit: 'g', kind: 'number', range: [0, 1500], names: ['BILKOVINY', 'BILKOVINA', 'PROTEIN', 'PROTEINY', 'B'] },
  carbs: { label: 'Sacharidy', unit: 'g', kind: 'number', range: [0, 1500], names: ['SACHARIDY', 'SACHARID', 'CARBS', 'S'] },
  fat: { label: 'Tuky', unit: 'g', kind: 'number', range: [0, 1500], names: ['TUKY', 'FAT', 'FATS', 'T'] },
  fiber: { label: 'Vláknina', unit: 'g', kind: 'number', range: [0, 300], names: ['VLAKNINA', 'FIBER', 'FIBRE'] },
  steps: { label: 'Kroky', kind: 'number', range: [0, 200000], names: ['KROKY', 'POCET KROKU', 'STEPS'] },
  hunger: { label: 'Pocit hladu', kind: 'feeling', names: ['POCIT HLADU', 'HLAD', 'HUNGER'], trim: /\s*pocit hladu/i,
    options: ['Žádný pocit hladu', 'Nízký pocit hladu', 'Průměrný pocit hladu', 'Vysoký pocit hladu', 'Velmi vysoký pocit hladu'] },
  hydration: { label: 'Hydratace', kind: 'feeling', names: ['HYDRATACE', 'PITNY REZIM', 'HYDRATION'],
    options: ['velmi hydratovaný', 'hydratovaný', 'částečně hydratovaný', 'dehydratovaný', 'velmi dehydratovaný'] },
  sleep: { label: 'Spánek', kind: 'feeling', names: ['SPANEK', 'DELKA SPANKU', 'SLEEP'], trim: /\s*hodin$/i,
    options: ['8+ hodin', '7-8 hodin', '6-7 hodin', '5-6 hodin', '< 5 hodin'] },
  stress: { label: 'Stres', kind: 'feeling', names: ['STRES', 'STRESS'], trim: /\s*stres$/i,
    options: ['Žádný stres', 'Nízký stres', 'Průměrný', 'Vysoký stres', 'Velmi vysoký stres'] },
  performance: { label: 'Výkon', kind: 'feeling', names: ['VYKON', 'VYKON NA TRENINKU', 'PERFORMANCE'],
    options: ['Výborný', 'Dobrý', 'Průměrný', 'Podprůměrný', 'Velmi podprůměrný', 'Bez tréninku'] },
  recovery: { label: 'Regenerace', kind: 'feeling', names: ['REGENERACE', 'RECOVERY'],
    options: ['Výborná', 'Dobrá', 'Průměrná', 'Podprůměrná', 'Velmi podprůměrná', 'Bez tréninku'] },
  training: { label: 'Trénink', kind: 'text', names: ['TRENINK', 'TRAINING'] },
  menstruation: { label: 'Menstruace', kind: 'text', names: ['MENSTRUACE', 'CYKLUS'] },
  notes: { label: 'Poznámky', kind: 'text', names: ['POZNAMKY', 'POZNAMKA', 'KOMENTAR', 'NOTES'] },
};

const DATE_NAMES = ['DATUM', 'DEN', 'DATE'];

/** Upper case, no diacritics, no units in brackets, no punctuation. */
export function normalizeHeader(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFD').replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[([].*?[)\]]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const EXACT = new Map<string, ColumnRole>([
  ...DATE_NAMES.map((n) => [n, 'date'] as const),
  ...FIELD_IDS.flatMap((id) => FIELDS[id].names.map((n) => [n, id] as const)),
]);

export const exactRole = (header: unknown): ColumnRole | null =>
  EXACT.get(normalizeHeader(header)) ?? null;

/** Words that turn a familiar name into something else ("tělesný tuk"). */
const MISLEADING = /\b(TELESN\w*|CIL\w*|PLNENI|ZMENA|PRUMER\w*|KATEGORIE|KVALITA|SVAL\w*)\b/;

/**
 * A likely but unproven field for a header, e.g. "KROKY CELKEM". Only a
 * suggestion for the person to confirm; never written to on its own.
 */
export function suggestRole(header: unknown): FieldId | null {
  const h = normalizeHeader(header);
  if (!h || MISLEADING.test(h)) return null;
  const words = h.split(' ');
  for (const id of FIELD_IDS) {
    if (FIELDS[id].names.some((n) => n.length >= 4 && words.includes(n))) return id;
  }
  return null;
}
