import Link from 'next/link';
import { ArrowRight, CalendarRange, Check, ClipboardCheck, GraduationCap, Hourglass, UserRoundCheck } from 'lucide-react';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb, type DB } from '@/lib/db';
import { addDays, formatDate, formatDayShort, formatTime, isoWeekday, startOfMonth, todayIST } from '@/lib/dates';
import { isManager, type Actor } from '@/lib/services/access';
import { getSettings, type Settings } from '@/lib/services/settings';
import { calendarFor, isWorkingDay, listHolidays } from '@/lib/services/calendar';
import { dailyClassSummary, dailyTrend, lowAttendance, studentRangeReport } from '@/lib/services/reports';
import { myStaffToday, staffRegister, studentHistory } from '@/lib/services/attendance';
import { listLeaves } from '@/lib/services/leaves';
import { className, classesOfTeacher, listPeriods, teacherTimetable } from '@/lib/services/academics';
import { listStudents } from '@/lib/services/students';
import { Badge, Card, Empty, LinkButton, PageHeader, Pct, Stat, TableCard } from '@/components/ui';
import { StackBar, STATUS_COLORS, TrendBars } from '@/components/charts';
import { CheckIn } from '@/components/attendance/CheckIn';
import { StudentStatusBadge } from '@/components/status';

export const metadata = { title: 'Overview' };

export default async function Dashboard() {
  const user = await requireUser();
  const db = await getDb();
  const actor = actorOf(user);
  const s = await getSettings(db);
  const today = todayIST();
  const greeting = `Good ${Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(new Date())) < 12 ? 'morning' : 'afternoon'}, ${user.name.split(' ')[0]}`;
  const day = await isWorkingDay(db, today);
  const subtitle = `${formatDate(today)} · ${day.working ? 'School day' : `No school — ${day.reason}`}`;

  return (
    <>
      <PageHeader title={greeting} subtitle={subtitle} />
      {isManager(actor) ? <ManagerView db={db} actor={actor} s={s} today={today} />
        : actor.role === 'teacher' ? <TeacherView db={db} actor={actor} s={s} today={today} working={day.working} reason={day.reason} />
          : <ParentView db={db} actor={actor} s={s} today={today} />}
    </>
  );
}

async function upcomingHolidays(db: DB, today: string) {
  return (await listHolidays(db, today, addDays(today, 90))).filter((h) => h.kind !== 'working_day').slice(0, 4);
}

function Holidays({ items }: { items: Awaited<ReturnType<typeof upcomingHolidays>> }) {
  return (
    <Card title="Upcoming holidays" actions={<Link href="/holidays" className="text-[13px] text-muted hover:text-ink">View all</Link>} padded={false}>
      {items.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">No holidays in the next 90 days.</p> : (
        <ul className="divide-y divide-line">
          {items.map((h) => (
            <li key={h.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="text-[13.5px] text-ink">{h.name}</span>
              <span className="num text-[12.5px] text-muted">{h.startDate === h.endDate ? formatDayShort(h.startDate) : `${formatDayShort(h.startDate)} – ${formatDayShort(h.endDate)}`}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

async function ManagerView({ db, actor, s, today }: { db: DB; actor: Actor; s: Settings; today: string }) {
  const monthStart = startOfMonth(today);
  const [classes, staffReg, trend, low, pending, holidays, students] = await Promise.all([
    dailyClassSummary(db, today), staffRegister(db, actor, today), dailyTrend(db, addDays(today, -27), today),
    lowAttendance(db, { from: monthStart, to: today, threshold: s.minAttendancePct }), listLeaves(db, actor, { status: 'pending' }),
    upcomingHolidays(db, today), listStudents(db, actor),
  ]);
  const t = classes.reduce((a, c) => ({ present: a.present + c.present, late: a.late + c.late, halfDay: a.halfDay + c.halfDay, leave: a.leave + c.leave, absent: a.absent + c.absent }), { present: 0, late: 0, halfDay: 0, leave: 0, absent: 0 });
  const marked = classes.filter((c) => c.marked);
  const notMarked = classes.filter((c) => !c.marked && c.strength > 0);
  const recorded = t.present + t.late + t.halfDay + t.absent + t.leave;
  const pctToday = recorded ? Math.round(((t.present + t.late + t.halfDay * 0.5) / recorded) * 1000) / 10 : null;
  const st = staffReg.rows.reduce((a, r) => { const k = r.record?.status ?? 'none'; a[k] = (a[k] ?? 0) + 1; return a; }, {} as Record<string, number>);
  const decide = pending.filter((l) => l.canDecide);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Students" icon={<GraduationCap />} accent="blue" value={students.length} hint={`${classes.length} classes`} />
        <Stat label="Attendance today" icon={<ClipboardCheck />} accent="green" value={pctToday === null ? '—' : `${pctToday}%`} hint={`${marked.length} of ${classes.filter((c) => c.strength > 0).length} classes marked`} tone={pctToday !== null && pctToday < s.minAttendancePct ? 'bad' : undefined} />
        <Stat label="Staff present" icon={<UserRoundCheck />} accent="violet" value={`${(st.present ?? 0) + (st.late ?? 0) + (st.half_day ?? 0)}/${staffReg.rows.length}`} hint={`${st.late ?? 0} late · ${st.on_leave ?? 0} on leave`} />
        <Stat label="Pending leave" icon={<Hourglass />} accent="amber" value={decide.length} hint={<Link href="/leaves?status=pending" className="hover:text-ink">Review requests →</Link>} tone={decide.length ? 'warn' : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Attendance, last 4 weeks" description="Share of students present each school day" className="lg:col-span-2">
          <TrendBars data={trend} threshold={s.minAttendancePct} />
        </Card>
        <Card title="Today">
          <p className="mb-3 text-[12.5px] font-medium text-muted">Students</p>
          <StackBar parts={[
            { label: 'Present', value: t.present, color: STATUS_COLORS.present }, { label: 'Late', value: t.late, color: STATUS_COLORS.late },
            { label: 'Half day', value: t.halfDay, color: STATUS_COLORS.halfDay }, { label: 'Leave', value: t.leave, color: STATUS_COLORS.leave },
            { label: 'Absent', value: t.absent, color: STATUS_COLORS.absent },
          ]} />
          <p className="mb-3 mt-6 text-[12.5px] font-medium text-muted">Staff</p>
          <StackBar parts={[
            { label: 'Present', value: st.present ?? 0, color: STATUS_COLORS.present }, { label: 'Late', value: st.late ?? 0, color: STATUS_COLORS.late },
            { label: 'On leave', value: st.on_leave ?? 0, color: STATUS_COLORS.leave }, { label: 'Absent', value: st.absent ?? 0, color: STATUS_COLORS.absent },
            { label: 'Not marked', value: st.none ?? 0, color: STATUS_COLORS.notMarked },
          ]} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Registers not taken today" padded={false} actions={<Link href="/attendance" className="text-[13px] text-muted hover:text-ink">Open register</Link>}>
          {notMarked.length === 0 ? (
            <div className="flex items-center gap-2 px-5 py-8 text-[13px] text-muted"><Check className="size-4 text-[#12b76a]" /> Every class has been marked.</div>
          ) : (
            <ul className="divide-y divide-line">
              {notMarked.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <Link href={`/attendance?class=${c.id}&date=${today}`} className="flex items-center justify-between px-5 py-3 hover:bg-canvas">
                    <span className="text-[13.5px] text-ink">{className(c)}</span>
                    <span className="flex items-center gap-2 text-[12.5px] text-muted">{c.strength} students <ArrowRight className="size-3.5" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <TableCard title="Below required attendance" description={`Under ${s.minAttendancePct}% this month`} actions={<Link href="/reports?tab=low" className="text-[13px] text-muted hover:text-ink">Full report</Link>}>
          {low.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">No students below {s.minAttendancePct}%.</p> : (
            <table className="table">
              <tbody>
                {low.slice(0, 6).map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/students/${r.id}`} className="font-medium text-ink hover:underline">{r.name}</Link></td>
                    <td className="text-muted">{r.className ? className({ name: r.className, section: r.section ?? '' }) : '—'}</td>
                    <td className="text-right"><Pct value={r.pct} threshold={s.minAttendancePct} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableCard>
      </div>
      <Holidays items={holidays} />
    </div>
  );
}

async function TeacherView({ db, actor, s, today, working, reason }: { db: DB; actor: Actor; s: Settings; today: string; working: boolean; reason: string | null }) {
  const mine = await classesOfTeacher(db, actor.staffId);
  const ids = mine.map((c) => c.id);
  const [me, summary, tt, periods, pending, low, holidays] = await Promise.all([
    myStaffToday(db, actor, today), dailyClassSummary(db, today, ids),
    actor.staffId ? teacherTimetable(db, actor.staffId) : Promise.resolve([]), listPeriods(db),
    listLeaves(db, actor, { status: 'pending' }), lowAttendance(db, { from: startOfMonth(today), to: today, threshold: s.minAttendancePct, classIds: ids }),
    upcomingHolidays(db, today),
  ]);
  const wd = isoWeekday(today);
  const todays = periods.map((p) => ({ p, e: tt.find((t) => t.day === wd && t.periodId === p.id) })).filter((x) => x.e);

  return (
    <div className="space-y-6">
      <Card title="My attendance">
        {actor.staffId ? <CheckIn checkIn={me?.checkIn ?? null} checkOut={me?.checkOut ?? null} status={me?.status ?? null} working={working} reason={reason} />
          : <p className="text-[13px] text-muted">Your login is not linked to a staff record yet. Ask the admin to link it.</p>}
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="My class register" padded={false}>
          {summary.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">You are not the class teacher of any class.</p> : (
            <ul className="divide-y divide-line">
              {summary.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="font-medium text-ink">{className(c)}</p>
                    <p className="text-[12.5px] text-muted">{c.marked ? `${c.present + c.late} present · ${c.absent} absent · ${c.leave} leave` : `${c.strength} students · not marked`}</p>
                  </div>
                  {working && <LinkButton href={`/attendance?class=${c.id}&date=${today}`} variant={c.marked ? 'secondary' : 'primary'} size="sm">{c.marked ? 'Edit' : 'Take attendance'}</LinkButton>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Today's periods" padded={false} actions={<Link href="/timetable" className="text-[13px] text-muted hover:text-ink">Week</Link>}>
          {todays.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">No periods scheduled for you today.</p> : (
            <ul className="divide-y divide-line">
              {todays.map(({ p, e }) => (
                <li key={p.id} className="flex items-center justify-between px-5 py-3">
                  <span><span className="font-medium text-ink">{e!.subjectName}</span> <span className="text-muted">· {className({ name: e!.className, section: e!.section })}</span></span>
                  <span className="num text-[12.5px] text-muted">{formatTime(p.startTime)} – {formatTime(p.endTime)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Leave requests to review" padded={false} actions={<Link href="/leaves" className="text-[13px] text-muted hover:text-ink">All leave</Link>}>
          {pending.filter((l) => l.canDecide).length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">Nothing waiting for you.</p> : (
            <ul className="divide-y divide-line">
              {pending.filter((l) => l.canDecide).slice(0, 5).map((l) => (
                <li key={l.leave.id} className="flex items-center justify-between px-5 py-3">
                  <span className="text-[13.5px] text-ink">{l.studentName ?? l.staffName}</span>
                  <span className="text-[12.5px] text-muted">{formatDayShort(l.leave.fromDate)}{l.leave.toDate !== l.leave.fromDate ? ` – ${formatDayShort(l.leave.toDate)}` : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <TableCard title="Below required attendance" description={`Under ${s.minAttendancePct}% this month`}>
          {low.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">No students below {s.minAttendancePct}%.</p> : (
            <table className="table"><tbody>
              {low.slice(0, 6).map((r) => (
                <tr key={r.id}><td><Link href={`/students/${r.id}`} className="font-medium text-ink hover:underline">{r.name}</Link></td><td className="text-right"><Pct value={r.pct} threshold={s.minAttendancePct} /></td></tr>
              ))}
            </tbody></table>
          )}
        </TableCard>
      </div>
      <Holidays items={holidays} />
    </div>
  );
}

async function ParentView({ db, actor, s, today }: { db: DB; actor: Actor; s: Settings; today: string }) {
  const kids = await listStudents(db, actor);
  const from = startOfMonth(today);
  const [report, holidays, cal] = await Promise.all([
    studentRangeReport(db, { from, to: today, studentIds: kids.map((k) => k.student.id) }), upcomingHolidays(db, today), calendarFor(db, addDays(today, -13), today),
  ]);
  const histories = await Promise.all(kids.map((k) => studentHistory(db, k.student.id, addDays(today, -13), today)));
  if (!kids.length) {
    return <Card><Empty title="No students linked yet">Ask the school to link your child to this login.</Empty></Card>;
  }
  return (
    <div className="space-y-6">
      {kids.map((k, i) => {
        const r = report.find((x) => x.id === k.student.id);
        const byDate = new Map(histories[i].map((h) => [h.date, h.status]));
        const todayStatus = byDate.get(today);
        return (
          <Card key={k.student.id} title={<Link href={`/students/${k.student.id}`} className="hover:underline">{k.student.name}</Link>}
            description={k.className ? className({ name: k.className, section: k.section ?? '' }) : 'No class'}
            actions={<LinkButton href={`/leaves?apply=${k.student.id}`} variant="secondary" size="sm"><CalendarRange className="size-4" /> Apply for leave</LinkButton>}>
            <div className="grid gap-6 sm:grid-cols-3">
              <div><p className="text-[12.5px] text-muted">Today</p><div className="mt-1.5">{todayStatus ? <StudentStatusBadge status={todayStatus} /> : <Badge>Not marked</Badge>}</div></div>
              <div><p className="text-[12.5px] text-muted">This month</p><div className="mt-1.5"><Pct value={r?.pct ?? null} threshold={s.minAttendancePct} /></div></div>
              <div><p className="text-[12.5px] text-muted">Absent this month</p><p className="num mt-1 text-[15px] font-medium text-ink">{r?.absent ?? 0} day{r?.absent === 1 ? '' : 's'}</p></div>
            </div>
            <p className="mb-2 mt-6 text-[12.5px] text-muted">Last two weeks</p>
            <div className="flex flex-wrap gap-1.5">
              {cal.days.map((d) => {
                const st = byDate.get(d.date);
                const color = !d.working ? 'bg-canvas border-dashed' : st ? '' : 'bg-white';
                const fill = st ? { present: '#6ce9a6', late: '#fec84b', half_day: '#84caff', leave: '#bdb4fe', absent: '#fda29b' }[st] : undefined;
                return <span key={d.date} title={`${formatDayShort(d.date)} · ${!d.working ? d.reason : st ?? 'Not marked'}`} className={`size-6 rounded border border-line ${color}`} style={fill ? { background: fill, borderColor: fill } : undefined} />;
              })}
            </div>
          </Card>
        );
      })}
      <Holidays items={holidays} />
    </div>
  );
}
