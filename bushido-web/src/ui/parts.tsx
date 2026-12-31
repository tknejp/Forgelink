import type { ReactNode } from 'react';
import type { Day } from '../core/dates';
import type { FieldId } from '../core/fields';
import logo from '../logo.png';
import { initials } from './format';
import { href } from './hooks';
import { Icon } from './Icon';
import type { Autosave } from './useAutosave';

export const Logo = ({ size = 38 }: { size?: number }) => <img className="logo" src={logo} alt="" width={size} height={Math.round(size * 1.125)} />;
export const Avatar = ({ name, size = 38 }: { name: string; size?: number }) => <span className="avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.max(11, size * 0.34) }}>{initials(name)}</span>;
export const Me = ({ name }: { name: string }) => <a className="me" href={href('nastaveni')} aria-label="Profil a nastavení"><Avatar name={name} size={40} /></a>;

export const SaveState = ({ state }: { state: ReturnType<Autosave['state']> }) => (
  <span className="saving" role="status">{state === 'saving' ? 'Ukládám…' : state === 'saved' ? <><Icon name="check" size={14} weight={3.4} />Uloženo</> : null}</span>
);

export const SaveProblem = ({ auto, day, ids }: { auto: Autosave; day: Day; ids: FieldId[] }) =>
  auto.state(day, ids) !== 'failed' ? null : <Problem text={auto.problem!.text} signIn={auto.problem!.signIn} retry={auto.retry} />;

export function Problem({ text, signIn, retry }: { text: string; signIn?: () => void; retry?: () => void }) {
  return <p className="notice bad" role="alert"><span>{text}</span>{signIn ? <button onClick={signIn}>Přihlásit znovu</button> : retry && <button onClick={retry}>Zkusit znovu</button>}</p>;
}

export const Head = ({ back, title, sub, children }: { back?: string; title: ReactNode; sub?: ReactNode; children?: ReactNode }) => (
  <header className="head">{back ? <a className="square" href={back} aria-label="Zpět"><Icon name="left" /></a> : <Logo />}
    <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>{children}</header>
);
