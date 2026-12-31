import { useEffect, useMemo, useRef, useState } from 'react';
import { today as readToday } from '../core/dates';
import { demoReviews, demoSheets } from '../core/demo';
import { type Account, boot, getToken, pickSheets, SignedOut, signIn, signOut } from '../core/google';
import type { Review } from '../core/review';
import { type Client, GoogleSheet, openClient, prepareWeek, saveTo, type SheetSource, undoWeek } from '../core/source';
import { EMPTY, type Role, type Settings as Saved, settingsOf, type SettingsStore, tabMemory } from '../core/store';
import type { Mapping, Patch, Tracker, WritePlan } from '../core/tracker';
import type { WeekPlan } from '../core/week';
import { ClientHome } from './ClientHome';
import { CoachHome } from './CoachHome';
import { go } from './hooks';
import { Logo, Problem } from './parts';
import { Welcome } from './Welcome';

export type Save = (id: string, plan: (t: Tracker) => WritePlan) => Promise<void>;
export type Remap = (id: string, mapping: Mapping) => Promise<void>;
export interface Weeks {
  prepare: (id: string, monday: number, goals: Patch, texts: Record<number, string>) => Promise<WeekPlan | null>;
  undo: (id: string, plan: WeekPlan) => Promise<void>;
}

interface Session { role: Role; demo: boolean; sources: SheetSource[] }
type Boot = 'starting' | 'out' | 'offline' | 'unavailable' | 'in';

const problemOf = (e: unknown) => (e instanceof SignedOut ? e : new Error(e instanceof TypeError ? 'Nejsi online. Zkus to znovu, až budeš připojený.' : e instanceof Error ? e.message : 'Něco se nepovedlo.'));
const LOGIN: Record<string, string> = {
  denied: 'Přihlášení jsi zrušil/a. Můžeš to zkusit znovu.',
  files: 'Bez povolení k vybraným souborům na Disku appka tabulku nepřečte. Přihlas se znovu a povolení nech zaškrtnuté.',
  failed: 'Přihlášení se nedokončilo. Zkus to prosím znovu.',
};
/** Said once after coming back from Google, then gone from the address. */
function loginProblem() {
  const p = new URLSearchParams(location.search).get('login');
  if (p) history.replaceState(null, '', location.pathname + location.hash);
  return p ? LOGIN[p] ?? null : null;
}

/** A few at a time: Google limits how fast one person may read. */
async function openAll(sources: SheetSource[], mapping: (id: string) => Mapping) {
  const out: PromiseSettledResult<Client>[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < sources.length) {
      const i = next++;
      out[i] = (await Promise.allSettled([openClient(sources[i], mapping(sources[i].id))]))[0];
    }
  }));
  return out;
}

export function App() {
  const [today, setToday] = useState(() => readToday());
  const [state, setState] = useState<Boot>('starting');
  const [account, setAccount] = useState<Account | null>(null);
  const [settings, setSettings] = useState<Saved>(EMPTY);
  const store = useRef<SettingsStore | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [lost, setLost] = useState<string[]>([]);
  const [problem, setProblem] = useState<Error | null>(null);
  const [loading, setLoading] = useState(false);

  const google = (role: Role, ids: string[]): Session => ({ role, demo: false, sources: ids.map((id) => new GoogleSheet(id, getToken, tabMemory, readToday)) });
  const start = async () => {
    setState('starting');
    const b = await boot();
    if (b.state === 'in') {
      store.current = settingsOf(b.account.email);
      const s = await store.current.load();
      setAccount(b.account);
      setSettings(s);
      if (s.role && s.sheets.length) setSession(google(s.role, s.role === 'client' ? s.sheets.slice(0, 1) : s.sheets));
    }
    setState(b.state);
  };
  useEffect(() => {
    const said = loginProblem();
    if (said) setProblem(new Error(said));
    void start();
  }, []);
  const remember = (change: (s: Saved) => Saved) => setSettings((s) => { const n = change(s); store.current?.save(n); return n; });

  const mappingOf = (id: string) => (session?.demo ? {} : settings.columns[id] ?? {});
  const latest = useRef(mappingOf);
  latest.current = mappingOf;
  const load = async (s: Session, live: () => boolean) => {
    const all = await openAll(s.sources, (id) => latest.current(id));
    if (!live()) return;
    setClients(all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
    setLost(s.sources.filter((_, i) => all[i].status === 'rejected').map((x) => x.id));
    const failed = all.find((r) => r.status === 'rejected');
    setProblem(failed ? problemOf(failed.reason) : null);
    setLoading(false);
  };
  useEffect(() => {
    if (!session) return;
    let live = true;
    setLoading(true);
    setClients([]);
    void load(session, () => live);
    return () => { live = false; };
  }, [session]);

  // Back after a while: the day may have changed, and the other side may have written something.
  const seen = useRef(Date.now());
  useEffect(() => {
    const check = () => {
      if (document.hidden) { seen.current = Date.now(); return; }
      setToday(readToday());
      if (session && !session.demo && Date.now() - seen.current > 5 * 60_000) void load(session, () => true);
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [session]);

  const now = useRef(clients);
  now.current = clients;
  const change = async <T,>(id: string, work: (c: Client) => Promise<{ client: Client; result: T }>): Promise<T> => {
    try {
      const { client, result } = await work(now.current.find((x) => x.source.id === id)!);
      setClients((all) => all.map((x) => (x.source.id === id ? client : x)));
      return result;
    } catch (e) { throw problemOf(e); }
  };
  const save: Save = (id, plan) => change(id, async (c) => ({ client: await saveTo(c, plan), result: undefined }));
  const weeks: Weeks = {
    prepare: (id, monday, goals, texts) => change(id, async (c) => { const r = await prepareWeek(c, monday, goals, texts); return { client: r.client, result: r.made }; }),
    undo: (id, plan) => change(id, async (c) => ({ client: await undoWeek(c, plan), result: undefined })),
  };
  const remap: Remap = async (id, mapping) => {
    if (!session?.demo) remember((s) => ({ ...s, columns: { ...s.columns, [id]: mapping } }));
    await change(id, async (c) => ({ client: await openClient(c.source, mapping), result: undefined }));
  };

  const connect = async (role: Role) => {
    setProblem(null);
    try {
      const ids = await pickSheets(role === 'coach');
      if (!ids.length) return;
      // A client works with the first one; the rest stay for someone who is a coach too.
      const sheets = [...new Set(role === 'coach' ? [...settings.sheets, ...ids] : [ids[0], ...settings.sheets])];
      remember((s) => ({ ...s, role, sheets }));
      setSession(google(role, sheets));
      go();
    } catch (e) { setProblem(problemOf(e)); }
  };
  /** The same person can be a coach and a client: same sheets, other view. */
  const swap = () => {
    const role: Role = session?.role === 'coach' ? 'client' : 'coach';
    if (session?.demo) { demo(role); return; }
    remember((s) => ({ ...s, role }));
    setSession(google(role, role === 'client' ? settings.sheets.slice(0, 1) : settings.sheets));
    go();
  };
  const remove = (id: string) => {
    const sheets = settings.sheets.filter((x) => x !== id);
    remember((s) => ({ ...s, sheets, role: sheets.length ? s.role : null }));
    setClients((all) => all.filter((c) => c.source.id !== id));
    setLost((all) => all.filter((x) => x !== id));
    setSession((s) => (s && sheets.length ? { ...s, sources: s.sources.filter((x) => x.id !== id) } : null));
  };
  const leave = async () => {
    go();
    if (session?.demo) { setSession(null); setProblem(null); return; }
    try { await signOut(); } catch (e) { setProblem(problemOf(e)); return; }
    setSession(null); setAccount(null); setSettings(EMPTY); setProblem(null); setState('out');
  };
  const demo = (role: Role) => { setProblem(null); go(); setSession({ role, demo: true, sources: role === 'coach' ? demoSheets(today) : demoSheets(today).slice(0, 1) }); };

  const reviews = useMemo(() => (session?.demo ? demoReviews(today) : {
    load: (id: string) => settings.reviews[id] ?? null,
    store: (id: string, r: Review) => remember((s) => ({ ...s, reviews: { ...s.reviews, [id]: r } })),
  }), [session, settings.reviews, today]);

  if (state === 'starting' || (session && loading && !clients.length)) return <main className="splash"><Logo size={72} /><p className="muted" role="status">{state === 'starting' ? 'Otevírám…' : 'Načítám tabulky…'}</p></main>;
  if (!session) {
    return <Welcome state={state === 'in' ? 'choose' : state} name={account?.name} problem={problem?.message ?? null} busy={loading}
      signIn={signIn} connect={connect} demo={demo} retry={start} signOut={leave} />;
  }
  const banner = problem && <Problem text={problem.message} signIn={problem instanceof SignedOut ? signIn : undefined} retry={() => setSession({ ...session })} />;
  const me = {
    role: session.role, demo: session.demo, clients, lost, leave, change: () => connect(session.role), swap, remove,
    name: session.demo ? (session.role === 'coach' ? 'Ukázkový kouč' : clients[0]?.name ?? '') : account?.name ?? '',
    email: session.demo ? 'Vymyšlená data, nic se neukládá' : account?.email ?? '',
  };
  return session.role === 'client'
    ? <ClientHome key={clients[0]?.source.id ?? 'none'} client={clients[0] ?? null} today={today} save={save} remap={remap} me={me} banner={banner} />
    : <CoachHome clients={clients} today={today} save={save} remap={remap} weeks={weeks} reviews={reviews} me={me} banner={banner} />;
}
