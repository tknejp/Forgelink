import type { Role } from '../core/store';
import { Logo, Problem } from './parts';

interface Props {
  state: 'out' | 'offline' | 'unavailable' | 'choose';
  name?: string; problem: string | null; busy: boolean;
  signIn: () => void; connect: (r: Role) => void; demo: (r: Role) => void; retry: () => void; signOut: () => void;
}

export function Welcome({ state, name, problem, busy, signIn, connect, demo, retry, signOut }: Props) {
  return (
    <main className="welcome">
      <div className="hero"><Logo size={112} /><h1>Bushido Coaching</h1>
        <p>{state === 'choose' ? `Ahoj${name ? `, ${name.split(' ')[0]}` : ''}. Teď vyber na Disku tabulku, se kterou má appka pracovat. K ostatním souborům přístup nedostane.`
          : 'Zapiš den během chvilky. Všechno se samo uloží do tabulky, kterou sleduje tvůj kouč.'}</p></div>
      {problem && <Problem text={problem} />}
      {state === 'offline' && <Problem text="Nejsi online. Zkus to, až budeš připojený." retry={retry} />}
      <div className="stack">
        {state === 'out' && <button className="btn red big" onClick={signIn}>Přihlásit se přes Google</button>}
        {state === 'choose' && <>
          <button className="btn red big" disabled={busy} onClick={() => connect('client')}>Připojit moji tabulku</button>
          <button className="btn big" disabled={busy} onClick={() => connect('coach')}>Jsem kouč, připojit klienty</button>
          <button className="btn plain" onClick={signOut}>Přihlásit se jiným účtem</button></>}
        {state !== 'choose' && <div className="try"><p className="muted">Vyzkoušet na vymyšlených datech</p>
          <div><button className="btn" onClick={() => demo('client')}>Jako klient</button><button className="btn" onClick={() => demo('coach')}>Jako kouč</button></div></div>}
        {state === 'out' && <a className="privacy" href="/soukromi">Soukromí</a>}
      </div>
    </main>
  );
}
