import { useState } from 'react';
import type { Client } from '../core/source';
import type { Role } from '../core/store';
import { href } from './hooks';
import { Avatar, Head, SaveState } from './parts';
import { currentLook, type Look, setLook } from './theme';

export interface AccountProps {
  role: Role; demo: boolean; name: string; email: string; clients: Client[];
  /** Sheets that would not open. */
  lost: string[];
  leave: () => void; change: () => void; swap: () => void; remove: (id: string) => void;
}
const LOOKS: [Look, string][] = [['dark', 'Tmavý'], ['light', 'Světlý'], ['auto', 'Podle zařízení']];

export function Settings({ role, demo, name, email, clients, lost, leave, change, swap, remove }: AccountProps) {
  const [look, set] = useState(currentLook);
  const [asked, ask] = useState<string | null>(null);
  const coach = role === 'coach';
  return <>
    <Head back={href()} title="Nastavení" sub={coach ? 'Tvůj účet a tabulky klientů' : undefined} />
    <div className="column">
      <section className="card person" aria-label="Profil"><Avatar name={name} size={44} /><div><b>{name}</b><small>{email}</small></div>
        <button className="btn small" onClick={leave}>{demo ? 'Ukončit' : 'Odhlásit'}</button></section>
      <section className="card list"><h2>{coach ? 'Tabulky klientů' : 'Propojení'}</h2>
        {!coach && <div><span><b>Google tabulka</b><small>{clients[0]?.name ?? 'Tabulka nejde otevřít'}</small>{clients[0] && <SaveState state={null} />}</span>
          <a className="btn small" href={href('sloupce')}>Sloupce</a>{!demo && <button className="btn small" onClick={change}>Změnit</button>}</div>}
        {coach && [...clients.map((c) => ({ id: c.source.id, name: c.name, bad: false })), ...lost.map((id) => ({ id, name: 'Nedostupná tabulka', bad: true }))].map((c) => (
          <div key={c.id}><span><b>{c.name}</b><small className={c.bad ? 'warn' : ''}>{c.bad ? 'Zkontroluj, že ti ji klient pořád sdílí' : 'Připojeno'}</small></span>
            {!demo && (asked === c.id ? <button className="btn small red" onClick={() => remove(c.id)}>Opravdu odebrat</button>
              : <button className="btn small" aria-label={`Odebrat ${c.name}`} onClick={() => ask(c.id)}>Odebrat</button>)}</div>))}
        {coach && !demo && <div><span><small>Odebráním zmizí klient jen z appky, jeho tabulka zůstane beze změny.</small></span><button className="btn small red" onClick={change}>Přidat klienta</button></div>}
      </section>
      <section className="card list"><div><span><b>{coach ? 'Zobrazení pro kouče' : 'Zobrazení pro klienta'}</b><small>{coach ? 'Jako klient si vyplňuješ vlastní den' : 'Jako kouč vidíš přehled klientů a nastavuješ cíle'}</small></span>
        <button className="btn small" onClick={swap}>{coach ? 'Přepnout na klienta' : 'Přepnout na kouče'}</button></div></section>
      <section className="card"><h2>Vzhled</h2><div className="switch" role="group" aria-label="Vzhled">{LOOKS.map(([id, label]) => (
        <button key={id} aria-pressed={look === id} onClick={() => { setLook(id); set(id); }}>{label}</button>))}</div></section>
    </div>
  </>;
}
