import { type Day, formatDay, weekdayName } from '../core/dates';
import type { Client } from '../core/source';
import { type Overview } from '../core/stats';
import { calendarLink, canUndo, checked, dueOf, planReview, type Review, undo } from '../core/review';
import { days, DOW, percent, signed } from './format';
import { Icon } from './Icon';

const LONG = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];
export const relative = (day: Day, today: Day) =>
  day < today ? `${days(today - day)} po termínu` : day === today ? 'dnes' : day === today + 1 ? 'zítra' : `${weekdayName(day)} ${formatDay(day)}`;

export function DayPick({ name, value, pick }: { name: string; value: number | null; pick: (day: number) => void }) {
  return <div className="rv-days" role="group" aria-label={`Den kontroly, ${name}`}>{DOW.map((d, i) => (
    <button key={d} aria-label={LONG[i]} aria-pressed={value === i} onClick={() => pick(i)}>{d}</button>))}</div>;
}

interface Props { client: Client; review: Review | null; o: Overview; why: string[]; today: Day; set: (r: Review) => void; next: { name: string; go: () => void } | null }

/** The check itself, on top of the client's page. */
export function ReviewCard({ client, review, o, why, today, set, next }: Props) {
  const due = review && dueOf(review), done = !!review && canUndo(review, today);
  const now = due !== null && due <= today;
  const title = !review ? 'Kdy chceš kontrolovat?' : done ? 'Zkontrolováno' : due! < today ? `Kontrola je ${relative(due!, today)}` : due === today ? 'Kontrola je dnes' : `Další kontrola: ${relative(due!, today)}`;
  return (
    <section className={`plate rv-card${now ? ' rv-now' : done ? ' rv-done' : ''}`}>
      <div className="rv-head">
        <div><h2>{done && <Icon name="check" size={24} weight={3.4} />}{title}</h2>
          <p className="muted">{!review ? 'Vyber den v týdnu. Klient se ti pak sám ozve v seznamu.' : done ? `Další kontrola: ${relative(due!, today)}` : review.at ? `Naposledy zkontrolováno ${formatDay(review.at)}` : 'Zatím bez kontroly.'}</p></div>
        {review && <div className="rv-act">
          {done ? <button className="soft" onClick={() => set(undo(review))}>Vrátit</button>
            : <button className={now ? 'primary' : 'soft'} onClick={() => set(checked(review, today))}><Icon name="check" size={20} weight={3} />{now ? 'Zkontrolováno' : 'Zkontrolovat už teď'}</button>}
          {done && next && <button className="primary" onClick={next.go}>Další: {next.name}<Icon name="right" size={18} weight={3} /></button>}
        </div>}
      </div>
      <dl className="rv-facts">
        <div><dt>Dny s odpověďmi</dt><dd>{o.asked ? `${o.asked - o.missing} ${[1, 5].includes(o.asked) ? 'z' : 'ze'} ${o.asked}` : '–'}</dd></div>
        <div><dt>Kalorie z cíle</dt><dd>{o.kcal === null ? '–' : percent(o.kcal)}</dd></div>
        <div><dt>Ø váha proti minulu</dt><dd>{o.weightChange === null ? '–' : signed(o.weightChange)}</dd></div>
        <div className="rv-why"><dt>Na co se podívat</dt><dd>{why.length ? why.map((w) => <span key={w}>{w}</span>) : 'Nic nevybočuje'}</dd></div>
      </dl>
      <div className="rv-set"><b>Den kontroly</b><DayPick name={client.name} value={review?.weekday ?? null} pick={(d) => { if (d !== review?.weekday) set(planReview(review, d, today)); }} />
        {review && <a className="link" href={calendarLink(client.name, review, today)} target="_blank" rel="noreferrer"><Icon name="bell" size={20} />Připomínat v Kalendáři Google</a>}</div>
    </section>
  );
}
