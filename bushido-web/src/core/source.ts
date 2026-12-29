import {
  type CellWrite, columnLetter, type Mapping, newestRow, type RawTab, parseTracker, type Tracker,
} from './tracker';

/** A client's sheet: a real Google Sheet or the in-memory demo. */
export interface SheetSource {
  id: string;
  load(mapping: Mapping): Promise<{ title: string; tab: RawTab }>;
  write(tab: string, writes: CellWrite[]): Promise<void>;
}

export interface Client { source: SheetSource; name: string; mapping: Mapping; tracker: Tracker }

export async function openClient(source: SheetSource, mapping: Mapping): Promise<Client> {
  const { title, tab } = await source.load(mapping);
  return { source, name: title, mapping, tracker: parseTracker(tab, mapping) };
}

/**
 * Reads the sheet again right before writing, so that a row moved or a column
 * reordered in the meantime is still hit correctly.
 */
export async function saveTo(client: Client, plan: (t: Tracker) => { writes: CellWrite[] }): Promise<Client> {
  const fresh = await openClient(client.source, client.mapping);
  const { writes } = plan(fresh.tracker);
  if (!writes.length) return fresh;
  await client.source.write(fresh.tracker.tab, writes);
  return openClient(client.source, client.mapping);
}

const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const quote = (tab: string) => `'${tab.replaceAll("'", "''")}'`;

export class GoogleSheet implements SheetSource {
  constructor(readonly id: string, private token: () => Promise<string>) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${API}/${encodeURIComponent(this.id)}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${await this.token()}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      throw new Error(
        res.status === 401 ? 'Přihlášení ke Googlu vypršelo. Připoj ho znovu.'
          : res.status === 403 || res.status === 404 ? 'K tabulce nemám přístup. Vyber ji znovu z Disku.'
            : `Google Sheets teď neodpovídá správně (${res.status}). Zkus to za chvíli.`);
    }
    return res.json() as Promise<T>;
  }

  async load(mapping: Mapping) {
    const meta = await this.call<{
      properties: { title: string };
      sheets: { properties: { title: string; hidden?: boolean; sheetType?: string } }[];
    }>('?fields=properties.title,sheets.properties(title,hidden,sheetType)');
    const names = meta.sheets.map((s) => s.properties)
      .filter((p) => !p.hidden && (p.sheetType ?? 'GRID') === 'GRID').map((p) => p.title);

    const read = async (tabs: string[], render: string) => {
      const q = new URLSearchParams({ valueRenderOption: render, dateTimeRenderOption: 'SERIAL_NUMBER' });
      tabs.forEach((t) => q.append('ranges', quote(t)));
      const r = await this.call<{ valueRanges: { values?: RawTab['values'] }[] }>(`/values:batchGet?${q}`);
      return r.valueRanges.map((v) => v.values ?? []);
    };

    // The tab name is the client's business: take the one with the newest days.
    const all = await read(names, 'UNFORMATTED_VALUE');
    const best = all
      .map((values, i) => {
        const days = [...parseTracker({ name: '', values, formulas: [], options: {} }, mapping).days.keys()];
        return { i, values, newest: days.length ? Math.max(...days) : 0, count: days.length };
      })
      .sort((a, b) => b.newest - a.newest || b.count - a.count)[0];
    if (!best?.count) {
      return { title: meta.properties.title, tab: { name: names[0] ?? '', values: [], formulas: [], options: {} } };
    }
    const name = names[best.i];
    const [formulas] = await read([name], 'FORMULA');
    return {
      title: meta.properties.title,
      tab: { name, values: best.values, formulas, options: await this.dropdowns(name, newestRow(best.values, mapping)!) },
    };
  }

  private async dropdowns(tab: string, row: number): Promise<RawTab['options']> {
    const q = new URLSearchParams({
      ranges: `${quote(tab)}!${row + 1}:${row + 1}`,
      fields: 'sheets.data(startColumn,rowData.values.dataValidation.condition)',
    });
    const r = await this.call<{
      sheets: { data?: { startColumn?: number; rowData?: { values?: { dataValidation?: { condition?: {
        type: string; values?: { userEnteredValue?: string }[];
      } } }[] }[] }[] }[];
    }>(`?${q}`);
    const data = r.sheets[0]?.data?.[0];
    const options: RawTab['options'] = {};
    data?.rowData?.[0]?.values?.forEach((v, i) => {
      const c = v.dataValidation?.condition;
      const col = (data.startColumn ?? 0) + i;
      if (c?.type === 'BOOLEAN') options[col] = null;
      if (c?.type === 'ONE_OF_LIST') options[col] = (c.values ?? []).map((x) => x.userEnteredValue ?? '').filter(Boolean);
    });
    return options;
  }

  async write(tab: string, writes: CellWrite[]) {
    // RAW: a note that starts with "=" stays a note.
    await this.call('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: writes.map((w) => ({
          range: `${quote(tab)}!${columnLetter(w.ref.col)}${w.ref.row + 1}`,
          values: [[w.value]],
        })),
      }),
    });
  }
}
