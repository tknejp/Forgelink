import { type ReactNode, useEffect, useState } from 'react';
import type { Day } from '../core/dates';
import type { Client } from '../core/source';
import type { Remap, Save } from './App';
import { Calendar } from './Calendar';
import { Columns, needsAttention } from './Columns';
import { DayTab } from './DayTab';
import { go, href, usePhone, useRoute } from './hooks';
import { Icon, type IconName } from './Icon';
import { Head, Logo, Me } from './parts';
import { type AccountProps, Settings } from './Settings';
import { useAutosave } from './useAutosave';
import { WeekTab } from './WeekTab';

interface Props { client: Client | null; today: Day; save: Save; remap: Remap; me: AccountProps; banner: ReactNode }
const TABS: [string, IconName, string][] = [['', 'day', 'Den'], ['kalendar', 'calendar', 'Kalendář'], ['tyden', 'week', 'Týden']];

export function ClientHome({ client, me, banner, ...rest }: Props) {
  const page = useRoute()[0] ?? '';
  if (page === 'nastaveni') return <main className="client">{banner}<Settings {...me} /></main>;
  if (!client || !client.tracker.days.size) {
    return <main className="client"><Head title="Tabulka"><Me name={me.name} /></Head>{banner}
      {client && <p className="notice bad">V tabulce „{client.name}“ jsem nenašel žádnou část s datem a denními hodnotami. Zkontroluj, že je to správný soubor.</p>}
      <div className="column"><button className="btn red" onClick={me.change}>Vybrat jinou tabulku</button></div></main>;
  }
  return <Home client={client} me={me} banner={banner} page={page} {...rest} />;
}

function Home({ client, today, save, remap, me, banner, page }: Props & { client: Client; page: string }) {
  const [picked, setPicked] = useState(today);
  useEffect(() => setPicked(today), [today]);
  const auto = useAutosave(client, save);
  const phone = usePhone();
  const { tracker } = client;
  if (page === 'sloupce') return <main className="client"><Columns client={client} remap={remap} back={href('nastaveni')} /></main>;

  const pending = needsAttention(tracker.columns);
  const at = page === 'otazky' ? '' : page;
  const nav = <nav className="tabs" aria-label="Hlavní">{TABS.map(([to, icon, label]) => (
    <a key={to} href={href(to)} aria-current={at === to ? 'page' : undefined} onClick={() => { if (!to) setPicked(today); scrollTo(0, 0); }}><Icon name={icon} />{label}</a>))}</nav>;
  const avatar = <Me name={me.name} />;
  return (
    <main className="client tabbed">
      {!phone && <header className="topnav"><Logo /><b>Bushido Coaching</b>{nav}{me.demo && <span className="tag">Ukázka</span>}{avatar}</header>}
      {banner}
      {pending > 0 && <a className="notice ask" href={href('sloupce')}><span>{pending === 1 ? 'Jeden sloupec tabulky potřebuje potvrdit' : `Sloupce tabulky k potvrzení: ${pending}`}</span><Icon name="right" size={18} /></a>}
      {at === '' && <DayTab tracker={tracker} day={picked} today={today} pick={setPicked} auto={auto} phone={phone} asking={page === 'otazky'} avatar={phone ? avatar : null} />}
      {at === 'kalendar' && <Calendar tracker={tracker} today={today} selected={picked} onSelect={(d) => { setPicked(d); go(); }} />}
      {at === 'tyden' && <WeekTab tracker={tracker} today={today} />}
      {phone && nav}
    </main>
  );
}
