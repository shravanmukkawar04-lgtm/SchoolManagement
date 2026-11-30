import { CalendarCheck, CalendarDays, Plus, Sun } from 'lucide-react';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { isManager } from '@/lib/services/access';
import { calendarFor, listHolidays } from '@/lib/services/calendar';
import { getSettings } from '@/lib/services/settings';
import { daysBetween, endOfMonth, formatDate, startOfMonth, todayIST, WEEKDAYS } from '@/lib/dates';
import { Badge, Card, Empty, PageHeader, Stat, TableCard } from '@/components/ui';
import { HolidayDialog } from '@/components/forms/HolidayForm';
import { ConfirmButton } from '@/components/Modal';
import { deleteHolidayAction } from '@/app/actions';
import { MonthCalendar, monthOf, type CalDay } from '@/components/calendar/MonthCalendar';

export const metadata = { title: 'Holidays' };

const KIND = { holiday: ['Holiday', 'rose'], vacation: ['Vacation', 'violet'], working_day: ['Extra working day', 'green'] } as const;

export default async function HolidaysPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const manager = isManager(actorOf(user));
  const db = await getDb();
  const today = todayIST();
  const s = await getSettings(db);
  const from = s.academicYearStart ?? `${today.slice(0, 4)}-01-01`;
  const to = s.academicYearEnd ?? `${today.slice(0, 4)}-12-31`;
  const [all, month, year] = await Promise.all([listHolidays(db), calendarFor(db, startOfMonth(today), endOfMonth(today)), calendarFor(db, from, to)]);
  const calMonth = monthOf(sp.month, today);
  const shown = await calendarFor(db, `${calMonth}-01`, endOfMonth(`${calMonth}-01`));
  const days: Record<string, CalDay> = {};
  for (const d of shown.days) {
    const h = all.find((x) => x.startDate <= d.date && d.date <= x.endDate);
    days[d.date] = h?.kind === 'working_day' ? { tone: 'green', label: h.name }
      : h?.kind === 'holiday' ? { tone: 'rose', label: h.name }
        : h?.kind === 'vacation' ? { tone: 'violet', label: h.name }
          : !d.working ? { tone: 'off', label: null, title: 'Weekly off' }
            : { tone: 'gray', label: null, title: 'School day' };
  }
  const upcoming = all.filter((h) => h.endDate >= today);
  const past = all.filter((h) => h.endDate < today).reverse();

  const table = (rows: typeof all) => (
    <table className="table">
      <thead><tr><th>Name</th><th>Type</th><th>Dates</th><th className="text-right">Days</th>{manager && <th />}</tr></thead>
      <tbody>{rows.map((h) => (
        <tr key={h.id}>
          <td className="font-medium text-ink">{h.name}</td>
          <td><Badge tone={KIND[h.kind][1]}>{KIND[h.kind][0]}</Badge></td>
          <td className="num text-muted">{h.startDate === h.endDate ? formatDate(h.startDate) : `${formatDate(h.startDate)} – ${formatDate(h.endDate)}`}</td>
          <td className="num text-right">{daysBetween(h.startDate, h.endDate) + 1}</td>
          {manager && <td className="text-right"><div className="flex justify-end gap-3">
            <HolidayDialog holiday={h} trigger="Edit" variant="link" />
            <ConfirmButton action={deleteHolidayAction} fields={{ id: h.id }} variant="link" danger label={<span className="text-muted">Delete</span>} title={`Delete ${h.name}?`} body="These days go back to the normal weekly schedule." confirmLabel="Delete" />
          </div></td>}
        </tr>
      ))}</tbody>
    </table>
  );

  return (
    <>
      <PageHeader title="Holidays" subtitle={`Working days: ${s.workingDays.map((d) => WEEKDAYS[d - 1].slice(0, 3)).join(', ')}${manager ? ' · change them in Settings' : ''}`}
        actions={manager && <HolidayDialog trigger={<><Plus className="size-4" /> Add holiday</>} />} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="School days this month" icon={<CalendarCheck />} accent="green" value={month.workingDays.length} hint={`of ${month.days.length} days`} />
        <Stat label="School days this year" icon={<CalendarDays />} accent="blue" value={year.workingDays.length} hint={`${formatDate(from)} – ${formatDate(to)}`} />
        <Stat label="Upcoming holidays" icon={<Sun />} accent="rose" value={upcoming.filter((h) => h.kind !== 'working_day').length} />
      </div>
      <Card className="mb-6">
        <MonthCalendar month={calMonth} today={today} days={days} href={(m) => `/holidays?month=${m}`}
          legend={[{ tone: 'gray', label: 'School day' }, { tone: 'off', label: 'Weekly off' }, { tone: 'rose', label: 'Holiday' }, { tone: 'violet', label: 'Vacation' }, { tone: 'green', label: 'Extra working day' }]} />
        <p className="mt-3 text-[12.5px] text-muted">{shown.workingDays.length} school days this month</p>
      </Card>
      <div className="space-y-6">
        <TableCard title="Upcoming">{upcoming.length ? table(upcoming) : <Empty title="No upcoming holidays">{manager ? 'Add holidays, vacations or extra working days.' : undefined}</Empty>}</TableCard>
        {past.length > 0 && <TableCard title="Past">{table(past)}</TableCard>}
      </div>
      {manager && <Card className="mt-6"><p className="text-[13px] text-muted"><span className="font-medium text-ink">Extra working day</span> turns a normal day off (for example a Saturday) into a school day. Holidays and vacations block attendance on those dates and are left out of percentages.</p></Card>}
    </>
  );
}
