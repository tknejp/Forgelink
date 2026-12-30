import { useCallback, useEffect, useMemo, useState } from 'react';
import { today as readToday } from '../core/dates';
import { demoReviews, demoSheets } from '../core/demo';
import { getToken, googleReady, pickSheets } from '../core/google';
import { type Client, GoogleSheet, openClient, saveTo, type SheetSource } from '../core/source';
import { loadMapping, loadReview, loadSaved, type Role, storeMapping, storeReview, storeSaved } from '../core/store';
import type { Mapping, Tracker, WritePlan } from '../core/tracker';
import logo from '../logo.png';
import { ClientHome } from './ClientHome';
import { CoachHome } from './CoachHome';
import { Icon } from './Icon';
import { currentTheme, onSystemTheme, setTheme } from './theme';

export type Save = (id: string, plan: (t: Tracker) => WritePlan) => Promise<void>;
export type Remap = (id: string, mapping: Mapping) => Promise<void>;

interface Session { role: Role; demo: boolean; sources: SheetSource[] }

const google = (ids: string[]) => ids.map((id) => new GoogleSheet(id, getToken));
const message = (e: unknown) => (e instanceof TypeError ? 'Nejsi online. Zkus to znovu, až budeš připojený.' : e instanceof Error ? e.message : 'Něco se nepovedlo.');

function ThemeButton() {
  const [theme, set] = useState(currentTheme);
  useEffect(() => onSystemTheme(() => set(currentTheme())), []);
  const other = theme === 'light' ? 'dark' : 'light';
  const label = other === 'light' ? 'Světlý režim' : 'Tmavý režim';
  return <button className="square theme" aria-label={label} title={label} onClick={() => { setTheme(other); set(other); }}><Icon name={other === 'light' ? 'sun' : 'moon'} /></button>;
}

export function App() {
  const [today, setToday] = useState(() => readToday());
  useEffect(() => { // left open overnight
    const check = () => setToday(readToday());
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  const [session, setSession] = useState<Session | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const saved = useMemo(() => loadSaved(), [session]);

  const start = useCallback((s: Session) => {
    setProblem(null);
    setClients([]);
    setSession(s);
  }, []);

  useEffect(() => {
    if (!session) return;
    let live = true;
    setLoading(true);
    void Promise.allSettled(session.sources.map((s) => openClient(s, session.demo ? {} : loadMapping(s.id)))).then((all) => {
      if (!live) return;
      setClients(all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
      const failed = all.find((r) => r.status === 'rejected');
      setProblem(failed ? message(failed.reason) : null);
      setLoading(false);
    });
    return () => { live = false; };
  }, [session]);

  const replace = (c: Client) => setClients((all) => all.map((x) => (x.source.id === c.source.id ? c : x)));

  const save: Save = async (id, plan) => {
    const c = clients.find((x) => x.source.id === id)!;
    try {
      replace(await saveTo(c, plan));
    } catch (e) {
      throw new Error(message(e));
    }
  };
  const remap: Remap = async (id, mapping) => {
    const c = clients.find((x) => x.source.id === id)!;
    if (!session?.demo) storeMapping(id, mapping);
    replace(await openClient(c.source, mapping));
  };

  const connect = async (role: Role) => {
    setProblem(null);
    try {
      const ids = await pickSheets(role === 'coach');
      if (!ids.length) return;
      const before = role === 'coach' && session?.role === 'coach' && !session.demo ? session.sources.map((s) => s.id) : [];
      const sheets = [...new Set([...before, ...ids])];
      storeSaved({ role, sheets });
      start({ role, demo: false, sources: google(sheets) });
    } catch (e) {
      setProblem(message(e));
    }
  };

  if (!session) {
    const demo = (role: Role) => start({ role, demo: true, sources: role === 'coach' ? demoSheets(today) : demoSheets(today).slice(0, 1) });
    return (
      <main className="welcome">
        <ThemeButton />
        <img src={logo} alt="" width={104} height={117} />
        <h1>Bushido coaching</h1>
        <p className="muted">Denní zápis bez tabulky. Všechno se samo uloží tam, kde to kouč čeká.</p>
        {problem && <p className="notice bad" role="alert">{problem}</p>}
        {googleReady && saved && (
          <button className="primary" onClick={() => start({ role: saved.role, demo: false, sources: google(saved.sheets) })}>Pokračovat</button>
        )}
        {googleReady && (
          <div className="stack">
            <button className={saved ? 'soft' : 'primary'} onClick={() => connect('client')}>Připojit moji tabulku</button>
            <button className="soft" onClick={() => connect('coach')}>Jsem kouč, připojit klienty</button>
          </div>
        )}
        <div className="stack">
          {googleReady && <p className="muted small">Nebo si to vyzkoušej na vymyšlených datech:</p>}
          <button className={googleReady ? 'soft' : 'primary'} onClick={() => demo('client')}>Ukázka pro klienta</button>
          <button className="soft" onClick={() => demo('coach')}>Ukázka pro kouče</button>
        </div>
      </main>
    );
  }

  const leave = () => { setSession(null); setProblem(null); };
  return (
    <>
      <header className={session.role === 'coach' ? 'top wide' : 'top'}>
        <button className="brand" onClick={leave} aria-label="Zpět na úvod">
          <img src={logo} alt="" width={32} height={36} />
          <span>Bushido coaching</span>
        </button>
        {session.demo && <span className="tag">Ukázka</span>}
        <ThemeButton />
      </header>
      {problem && <p className="notice bad" role="alert">{problem}</p>}
      {loading && <p className="muted loading" role="status">Načítám tabulky…</p>}
      {!loading && session.role === 'client' && clients[0] && (
        <ClientHome client={clients[0]} today={today} save={save} remap={remap} />
      )}
      {!loading && session.role === 'coach' && (
        <CoachHome clients={clients} today={today} save={save} remap={remap}
          reviews={session.demo ? demoReviews(today) : { load: loadReview, store: storeReview }} add={session.demo ? undefined : () => connect('coach')} />
      )}
    </>
  );
}
