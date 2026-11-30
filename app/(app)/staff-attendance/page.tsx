import { redirect } from 'next/navigation';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { isManager } from '@/lib/services/access';
import { myStaffToday, staffHistory, staffRegister } from '@/lib/services/attendance';
import { isWorkingDay } from '@/lib/services/calendar';
import { staffRangeReport } from '@/lib/services/reports';
import { addDays, formatDate, formatDayShort, formatTime, isValidDate, startOfMonth, todayIST } from '@/lib/dates';
import { CalendarOff, Clock, LogIn, Plane, SunMedium, UserX } from 'lucide-react';
import { Badge, Card, Empty, PageHeader, Stat, TableCard } from '@/components/ui';
import { StaffStatusBadge } from '@/components/status';
import { CheckIn } from '@/components/attendance/CheckIn';
import { StaffRegister } from '@/components/attendance/StaffRegister';
import { DatePicker } from '@/components/attendance/DatePicker';

export const metadata = { title: 'Staff attendance' };

export default async function StaffAttendancePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const actor = actorOf(user);
  if (actor.role === 'parent') redirect('/');
  const db = await getDb();
  const today = todayIST();
  const todayInfo = await isWorkingDay(db, today);
  const me = actor.staffId ? await myStaffToday(db, actor, today) : null;
  const mine = actor.staffId && (
    <Card title="My check-in" className="mb-6">
      <CheckIn checkIn={me?.checkIn ?? null} checkOut={me?.checkOut ?? null} status={me?.status ?? null} working={todayInfo.working} reason={todayInfo.reason} />
    </Card>
  );

  if (!isManager(actor)) {
    if (!actor.staffId) return <><PageHeader title="My attendance" /><Card><Empty title="Not linked to a staff record">Ask the admin to link your login to your staff record.</Empty></Card></>;
    const [history, [month]] = await Promise.all([
      staffHistory(db, actor.staffId, addDays(today, -60), today),
      staffRangeReport(db, { from: startOfMonth(today), to: today }).then((r) => r.filter((x) => x.id === actor.staffId)),
    ]);
    return (
      <>
        <PageHeader title="My attendance" subtitle="Check in when you arrive and check out when you leave" />
        {mine}
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="This month" icon={<CalendarOff />} accent="blue" value={month?.pct == null ? '—' : `${month.pct}%`} />
          <Stat label="Days present" value={(month?.present ?? 0) + (month?.late ?? 0)} />
          <Stat label="Late" value={month?.late ?? 0} />
          <Stat label="On leave" value={month?.leave ?? 0} />
        </div>
        <TableCard title="Last 60 days">
          {history.length === 0 ? <Empty title="No records yet" /> : (
            <table className="table">
              <thead><tr><th>Date</th><th>Status</th><th>Check-in</th><th>Check-out</th></tr></thead>
              <tbody>{history.map((h) => <tr key={h.id}><td className="num">{formatDayShort(h.date)}</td><td><StaffStatusBadge status={h.status} /></td><td className="num text-muted">{formatTime(h.checkIn)}</td><td className="num text-muted">{formatTime(h.checkOut)}</td></tr>)}</tbody>
            </table>
          )}
        </TableCard>
      </>
    );
  }

  const date = sp.date && isValidDate(sp.date) && sp.date <= today ? sp.date : today;
  const reg = await staffRegister(db, actor, date);
  const c = reg.rows.reduce((a, r) => { const k = r.record?.status ?? 'none'; a[k] = (a[k] ?? 0) + 1; return a; }, {} as Record<string, number>);
  return (
    <>
      <PageHeader title="Staff attendance" subtitle="Check-in, check-out and leave for every staff member" actions={<DatePicker value={date} max={today} />} />
      {mine}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Present" icon={<LogIn />} accent="green" value={c.present ?? 0} />
        <Stat label="Late" icon={<Clock />} accent="amber" value={c.late ?? 0} tone={c.late ? 'warn' : undefined} />
        <Stat label="Half day" icon={<SunMedium />} accent="blue" value={c.half_day ?? 0} />
        <Stat label="On leave" icon={<Plane />} accent="violet" value={c.on_leave ?? 0} />
        <Stat label="Absent / not marked" icon={<UserX />} accent="rose" value={(c.absent ?? 0) + (c.none ?? 0)} tone={(c.absent ?? 0) + (c.none ?? 0) ? 'bad' : undefined} />
      </div>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-[16px] font-semibold">{formatDate(date)}</h2>
        {!reg.day.working && <Badge tone="amber">No school · {reg.day.reason}</Badge>}
      </div>
      {!reg.day.working ? <Card><Empty title="No school on this day">{reg.day.reason}</Empty></Card>
        : reg.rows.length === 0 ? <Card><Empty title="No staff registered" /></Card>
          : <StaffRegister key={date} date={date} rows={reg.rows.map((r) => ({ id: r.staff.id, name: r.staff.name, designation: r.staff.designation, department: r.departmentName, status: r.record?.status ?? null, checkIn: r.record?.checkIn ?? null, checkOut: r.record?.checkOut ?? null, onLeave: r.onLeave }))} />}
    </>
  );
}
