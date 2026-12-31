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
  hunger: { label: 'Pocit hladu', kind: 'feeling', names: ['POCIT HLADU', 'HLAD', 'HUNGER'],
    options: ['Žádný pocit hladu', 'Nízký pocit hladu', 'Průměrný pocit hladu', 'Vysoký pocit hladu', 'Velmi vysoký pocit hladu'] },
  hydration: { label: 'Hydratace', kind: 'feeling', names: ['HYDRATACE', 'PITNY REZIM', 'HYDRATION'],
    options: ['velmi hydratovaný', 'hydratovaný', 'částečně hydratovaný', 'dehydratovaný', 'velmi dehydratovaný'] },
  sleep: { label: 'Spánek', kind: 'feeling', names: ['SPANEK', 'DELKA SPANKU', 'SLEEP'],
    options: ['8+ hodin', '7-8 hodin', '6-7 hodin', '5-6 hodin', '< 5 hodin'] },
  stress: { label: 'Stres', kind: 'feeling', names: ['STRES', 'STRESS'],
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

/** How the guided entry asks for a field. */
export const QUESTIONS: Partial<Record<FieldId, string>> = {
  sleep: 'Jak dlouho jsi spal/a?',
  recovery: 'Jaká je tvoje regenerace?',
  stress: 'Kolik jsi měl/a stresu?',
  hunger: 'Jaký jsi měl/a hlad?',
  hydration: 'Jaká je hydratace?',
  performance: 'Jaký byl tvůj výkon?',
  training: 'Jaký byl trénink?',
};

const SCALE = ['#3da873', '#9cc454', '#ebc64c', '#e88d3f', '#e5484d'];
/** The same shades the coach's sheet gives the hydration options. */
const HYDRATION = ['#fcffbf', '#f8e585', '#f3d749', '#e2a742', '#d0783b'];

export const isRestDay = (option: string) => normalizeHeader(option) === 'BEZ TRENINKU';

/**
 * Place of an answer from best (0) to worst (4). Options are listed best first
 * in the sheets; "Bez tréninku" is not a rating. Null = not a rated option.
 */
export function rank(options: string[], value: unknown): number | null {
  const rated = options.filter((o) => !isRestDay(o));
  const at = rated.indexOf(String(value ?? ''));
  return at < 0 ? null : rated.length < 2 ? 0 : Math.round((at / (rated.length - 1)) * 4);
}

export const rankColor = (id: FieldId, r: number | null) =>
  r === null ? '#8a8a93' : (id === 'hydration' ? HYDRATION : SCALE)[r];
/** Readable ink on rankColor. */
export const rankInk = (id: FieldId, r: number | null) => (r === 4 && id !== 'hydration' ? '#fff' : '#18181b');
