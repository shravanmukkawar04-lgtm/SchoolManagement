import { notFound } from 'next/navigation';
import { requireManagerPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { getStaff, listDepartments } from '@/lib/services/staff';
import { staffHistory } from '@/lib/services/attendance';
import { staffRangeReport } from '@/lib/services/reports';
import { classesOfTeacher, className, listPeriods, teacherTimetable } from '@/lib/services/academics';
import { listLeaves } from '@/lib/services/leaves';
import { addDays, formatDate, formatDayShort, formatTime, startOfMonth, todayIST } from '@/lib/dates';
import { actorOf } from '@/lib/auth/current';
import { ROLE_LABEL } from '@/lib/services/access';
import { Avatar, Badge, Card, DL, PageHeader, Stat, TableCard, phoneFmt } from '@/components/ui';
import { LeaveStatusBadge, StaffStatusBadge } from '@/components/status';
import { StaffDialog } from '@/components/forms/StaffForms';
import { ConfirmButton } from '@/components/Modal';
import { setStaffActiveAction } from '@/app/actions';
import { TimetableGrid } from '@/components/timetable/Grid';

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireManagerPage();
  const db = await getDb();
  let r;
  try { r = await getStaff(db, Number(id)); } catch (e) { if (e instanceof AppError) notFound(); throw e; }
  const s = r.staff;
  const today = todayIST();
  const [depts, history, [month], ownClasses, tt, periods, leaves] = await Promise.all([
    listDepartments(db), staffHistory(db, s.id, addDays(today, -30), today),
    staffRangeReport(db, { from: startOfMonth(today), to: today }).then((x) => x.filter((y) => y.id === s.id)),
    classesOfTeacher(db, s.id), teacherTimetable(db, s.id), listPeriods(db),
    listLeaves(db, actorOf(user), { kind: 'staff' }).then((x) => x.filter((l) => l.leave.staffId === s.id).slice(0, 5)),
  ]);
  return (
    <>
      <PageHeader back={{ href: '/staff', label: 'Staff' }}
        title={<span className="flex items-center gap-3"><Avatar name={s.name} size="lg" /><span>{s.name} {!s.active && <Badge>Inactive</Badge>}</span></span>}
        subtitle={`${s.designation} · ${r.departmentName ?? 'No department'} · ${s.empCode}`}
        actions={<>
          <StaffDialog staff={s} variant="secondary" trigger="Edit" departments={depts.map((d) => ({ value: d.id, label: d.name }))} />
          <ConfirmButton action={setStaffActiveAction} fields={{ id: s.id, active: String(!s.active) }} size="md" danger={s.active}
            label={s.active ? 'Deactivate' : 'Reactivate'} title={s.active ? 'Deactivate staff member?' : 'Reactivate staff member?'}
            body={s.active ? 'They are removed from staff registers and pickers. History is kept.' : 'They appear in registers again.'} confirmLabel={s.active ? 'Deactivate' : 'Reactivate'} />
        </>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Attendance this month" value={month?.pct == null ? '—' : `${month.pct}%`} hint={`${month?.days ?? 0} days recorded`} />
        <Stat label="Late this month" value={month?.late ?? 0} />
        <Stat label="Leave this month" value={month?.leave ?? 0} />
        <Stat label="Periods per week" value={tt.length} hint={ownClasses.length ? `Class teacher of ${ownClasses.map(className).join(', ')}` : 'Not a class teacher'} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Details">
          <DL cols={1} items={[
            ['Type', s.staffType === 'teaching' ? 'Teaching' : 'Non-teaching'], ['Phone', phoneFmt(s.phone)], ['Email', s.email],
            ['Joined', s.joinDate ? formatDate(s.joinDate) : null], ['Login', r.userEmail ? `${r.userEmail} · ${ROLE_LABEL[r.userRole!]}` : 'No login — create one in Users & roles'],
          ]} />
        </Card>
        <TableCard title="Last 30 days">
          {history.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">No attendance recorded.</p> : (
            <table className="table">
              <thead><tr><th>Date</th><th>Status</th><th>In</th><th>Out</th></tr></thead>
              <tbody>{history.slice(0, 10).map((h) => <tr key={h.id}><td className="num">{formatDayShort(h.date)}</td><td><StaffStatusBadge status={h.status} /></td><td className="num text-muted">{formatTime(h.checkIn)}</td><td className="num text-muted">{formatTime(h.checkOut)}</td></tr>)}</tbody>
            </table>
          )}
        </TableCard>
        <TableCard title="Recent leave">
          {leaves.length === 0 ? <p className="px-5 py-8 text-center text-[13px] text-muted">No leave requests.</p> : (
            <table className="table"><tbody>{leaves.map((l) => <tr key={l.leave.id}><td className="num">{formatDayShort(l.leave.fromDate)}{l.leave.toDate !== l.leave.fromDate && ` – ${formatDayShort(l.leave.toDate)}`}</td><td className="text-right"><LeaveStatusBadge status={l.leave.status} /></td></tr>)}</tbody></table>
          )}
        </TableCard>
      </div>
      {tt.length > 0 && <div className="mt-6"><Card title="Weekly timetable" padded={false}><TimetableGrid periods={periods} entries={tt} mode="teacher" days={[1, 2, 3, 4, 5, 6]} /></Card></div>}
    </>
  );
}
