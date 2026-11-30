import { notFound, redirect } from 'next/navigation';
import { CalendarRange } from 'lucide-react';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { isManager } from '@/lib/services/access';
import { getStudent } from '@/lib/services/students';
import { className, listClasses } from '@/lib/services/academics';
import { listParents } from '@/lib/services/users';
import { studentHistory } from '@/lib/services/attendance';
import { studentRangeReport } from '@/lib/services/reports';
import { getSettings } from '@/lib/services/settings';
import { calendarFor } from '@/lib/services/calendar';
import { addDays, endOfMonth, formatDate, formatDayShort, startOfMonth, todayIST } from '@/lib/dates';
import { MonthCalendar, monthOf, type CalDay, type CalTone } from '@/components/calendar/MonthCalendar';
import { Avatar, Badge, Card, DL, LinkButton, PageHeader, Stat, TableCard, phoneFmt } from '@/components/ui';
import { StudentStatusBadge } from '@/components/status';
import { StudentDialog } from '@/components/forms/StudentForm';
import { ConfirmButton } from '@/components/Modal';
import { setStudentActiveAction } from '@/app/actions';

export default async function StudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const actor = actorOf(user);
  const db = await getDb();
  let r;
  try {
    r = await getStudent(db, actor, Number(id));
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    redirect('/students');
  }
  const s = r.student;
  const today = todayIST();
  const s0 = await getSettings(db);
  const yearFrom = s0.academicYearStart && s0.academicYearStart <= today ? s0.academicYearStart : addDays(today, -180);
  const [[month], [year], history, cal, classes, parents] = await Promise.all([
    studentRangeReport(db, { from: startOfMonth(today), to: today, studentIds: [s.id] }),
    studentRangeReport(db, { from: yearFrom, to: today, studentIds: [s.id] }),
    studentHistory(db, s.id, addDays(today, -59), today),
    calendarFor(db, `${monthOf(sp.month, today)}-01`, endOfMonth(`${monthOf(sp.month, today)}-01`)),
    isManager(actor) ? listClasses(db) : Promise.resolve([]),
    isManager(actor) ? listParents(db) : Promise.resolve([]),
  ]);
  const calMonth = monthOf(sp.month, today);
  const monthHist = await studentHistory(db, s.id, `${calMonth}-01`, endOfMonth(`${calMonth}-01`));
  const byDate = new Map(monthHist.map((h) => [h.date, h]));
  const STATUS_TONE: Record<string, [CalTone, string]> = { present: ['green', 'Present'], absent: ['red', 'Absent'], late: ['amber', 'Late'], half_day: ['blue', 'Half day'], leave: ['violet', 'Leave'] };
  const calDays: Record<string, CalDay> = {};
  for (const d of cal.days) {
    const h = byDate.get(d.date);
    calDays[d.date] = h ? { tone: STATUS_TONE[h.status][0], label: STATUS_TONE[h.status][1], title: h.remark ?? undefined }
      : !d.working ? { tone: d.reason === 'Weekly off' ? 'off' : 'rose', label: d.reason === 'Weekly off' ? null : d.reason }
        : { tone: 'gray', label: d.date <= today ? 'Not marked' : null };
  }
  const cls = r.className ? className({ name: r.className, section: r.section ?? '' }) : null;
  const recent = [...history].reverse().filter((h) => h.status !== 'present').slice(0, 10);

  return (
    <>
      <PageHeader back={{ href: '/students', label: 'Students' }}
        title={<span className="flex items-center gap-3"><Avatar name={s.name} size="lg" /><span>{s.name} {!s.active && <Badge>Inactive</Badge>}</span></span>}
        subtitle={`${cls ?? 'No class'} · Admission no. ${s.admissionNo}${s.rollNo ? ` · Roll ${s.rollNo}` : ''}`}
        actions={<>
          <LinkButton href={`/leaves?apply=${s.id}`} variant="secondary"><CalendarRange className="size-4" /> Apply for leave</LinkButton>
          {isManager(actor) && <>
            <StudentDialog student={s} variant="secondary" trigger="Edit" classes={classes.map((c) => ({ value: c.id, label: className(c) }))} parents={parents.map((p) => ({ value: p.id, label: `${p.name} · ${p.email}` }))} />
            <ConfirmButton action={setStudentActiveAction} fields={{ id: s.id, active: String(!s.active) }} size="md" danger={s.active}
              label={s.active ? 'Deactivate' : 'Reactivate'} title={s.active ? 'Deactivate student?' : 'Reactivate student?'}
              body={s.active ? 'The student leaves class registers and reports. Past attendance is kept.' : 'The student returns to their class register.'}
              confirmLabel={s.active ? 'Deactivate' : 'Reactivate'} />
          </>}
        </>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="This month" value={month?.pct === null || !month ? '—' : `${month.pct}%`} tone={month?.pct != null && month.pct < s0.minAttendancePct ? 'bad' : undefined} hint={`${month?.days ?? 0} days recorded`} />
        <Stat label="Since" value={year?.pct == null ? '—' : `${year.pct}%`} hint={formatDate(yearFrom)} tone={year?.pct != null && year.pct < s0.minAttendancePct ? 'bad' : undefined} />
        <Stat label="Absent (since)" value={year?.absent ?? 0} hint={`${year?.late ?? 0} late · ${year?.halfDay ?? 0} half days`} />
        <Stat label="Leave (since)" value={year?.leave ?? 0} hint={`Required: ${s0.minAttendancePct}%`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Attendance calendar" className="lg:col-span-2">
          <MonthCalendar month={calMonth} today={today} days={calDays} href={(m) => `/students/${s.id}?month=${m}`}
            legend={[{ tone: 'green', label: 'Present' }, { tone: 'amber', label: 'Late' }, { tone: 'blue', label: 'Half day' }, { tone: 'violet', label: 'Leave' }, { tone: 'red', label: 'Absent' }, { tone: 'rose', label: 'Holiday' }, { tone: 'off', label: 'Weekly off' }]} />
        </Card>
        <Card title="Details">
          <DL cols={1} items={[
            ['Class', cls], ['Date of birth', s.dob ? formatDate(s.dob) : null], ['Guardian', s.guardianName],
            ['Guardian phone', phoneFmt(s.guardianPhone)], ['Guardian email', s.guardianEmail], ['Parent login', r.parentName ? `${r.parentName} · ${r.parentEmail}` : null], ['Address', s.address],
          ]} />
        </Card>
      </div>

      <div className="mt-6">
        <TableCard title="Recent absences and remarks">
          {recent.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">Present every recorded day in the last 60 days.</p> : (
            <table className="table">
              <thead><tr><th>Date</th><th>Status</th><th>Remark</th></tr></thead>
              <tbody>{recent.map((h) => <tr key={h.id}><td className="num">{formatDayShort(h.date)}</td><td><StudentStatusBadge status={h.status} /></td><td className="text-muted">{h.remark ?? '—'}</td></tr>)}</tbody>
            </table>
          )}
        </TableCard>
      </div>
    </>
  );
}
