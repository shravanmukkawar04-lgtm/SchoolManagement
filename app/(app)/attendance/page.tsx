import { redirect } from 'next/navigation';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { isManager } from '@/lib/services/access';
import { classesOfTeacher, className, listClasses } from '@/lib/services/academics';
import { classRegister, TEACHER_EDIT_DAYS } from '@/lib/services/attendance';
import { dailyClassSummary } from '@/lib/services/reports';
import { daysBetween, formatDate, isValidDate, todayIST } from '@/lib/dates';
import { Badge, Card, Empty, PageHeader, Pct, TableCard } from '@/components/ui';
import { FilterBar, FilterSelect } from '@/components/FilterBar';
import { Register } from '@/components/attendance/Register';
import { DatePicker } from '@/components/attendance/DatePicker';
import Link from 'next/link';

export const metadata = { title: 'Student attendance' };

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ class?: string; date?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const actor = actorOf(user);
  if (actor.role === 'parent') redirect('/');
  const db = await getDb();
  const today = todayIST();
  const date = sp.date && isValidDate(sp.date) && sp.date <= today ? sp.date : today;
  const classes = isManager(actor) ? await listClasses(db) : await classesOfTeacher(db, actor.staffId);
  const opts = classes.map((c) => ({ value: c.id, label: className(c) }));
  const classId = Number(sp.class) || (actor.role === 'teacher' && classes.length === 1 ? classes[0].id : 0);

  const header = (
    <>
      <PageHeader title="Student attendance" subtitle="Daily register: present, absent, late, half day or leave" />
      <FilterBar>
        <FilterSelect name="class" defaultValue={classId ? String(classId) : ''} all={isManager(actor) ? 'All classes — summary' : 'Choose a class'} options={opts} />
        <input type="hidden" name="date" value={date} />
        <DatePicker value={date} max={today} />
      </FilterBar>
    </>
  );

  if (!classes.length) return <>{header}<Card><Empty title="No classes">{isManager(actor) ? 'Create classes first.' : 'You are not the class teacher of any class.'}</Empty></Card></>;

  if (!classId || !opts.some((o) => o.value === classId)) {
    const summary = await dailyClassSummary(db, date, isManager(actor) ? undefined : classes.map((c) => c.id));
    return (
      <>
        {header}
        <TableCard title={`Summary for ${formatDate(date)}`}>
          <table className="table">
            <thead><tr><th>Class</th><th className="text-right">Strength</th><th className="text-right">Present</th><th className="text-right">Absent</th><th className="text-right">Late</th><th className="text-right">Leave</th><th>Attendance</th><th /></tr></thead>
            <tbody>{summary.map((c) => (
              <tr key={c.id}>
                <td className="font-medium text-ink">{className(c)}</td>
                <td className="num text-right">{c.strength}</td>
                <td className="num text-right">{c.marked ? c.present : '—'}</td>
                <td className="num text-right">{c.marked ? c.absent : '—'}</td>
                <td className="num text-right">{c.marked ? c.late : '—'}</td>
                <td className="num text-right">{c.leave || '—'}</td>
                <td>{c.marked ? <Pct value={c.pct} /> : <Badge tone="amber">Not taken</Badge>}</td>
                <td className="text-right"><Link href={`/attendance?class=${c.id}&date=${date}`} className="text-[13px] font-medium text-ink hover:underline">{c.marked ? 'Open' : 'Take'}</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </TableCard>
      </>
    );
  }

  const reg = await classRegister(db, actor, classId, date);
  const tooOld = !isManager(actor) && daysBetween(date, today) > TEACHER_EDIT_DAYS;
  return (
    <>
      {header}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="text-[16px] font-semibold">{className(reg.cls)}</h2>
        <span className="text-[13px] text-muted">· {formatDate(date)}</span>
        {reg.marked ? <Badge tone="green" dot>Saved</Badge> : <Badge tone="amber" dot>Not taken yet</Badge>}
      </div>
      {!reg.day.working ? (
        <Card><Empty title="No school on this day">{reg.day.reason}. Pick another date.</Empty></Card>
      ) : reg.rows.length === 0 ? (
        <Card><Empty title="No students in this class">Add students to this class first.</Empty></Card>
      ) : (
        <>
          {tooOld && <p className="mb-3 rounded-md border border-line bg-canvas px-3 py-2 text-[13px] text-muted">Read-only: attendance older than {TEACHER_EDIT_DAYS} days can only be changed by the principal or admin.</p>}
          <Register key={`${classId}-${date}`} classId={classId} date={date} readOnly={tooOld}
            rows={reg.rows.map((r) => ({ id: r.student.id, name: r.student.name, rollNo: r.student.rollNo, admissionNo: r.student.admissionNo, status: r.status, remark: r.remark, onLeave: r.onLeave }))} />
        </>
      )}
    </>
  );
}
