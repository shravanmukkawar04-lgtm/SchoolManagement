import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plus } from 'lucide-react';
import { requireManagerPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { classAllocations, classTimetable, className, getClass, listPeriods, listSubjects } from '@/lib/services/academics';
import { teacherOptions } from '@/lib/services/staff';
import { getSettings } from '@/lib/services/settings';
import { studentRangeReport } from '@/lib/services/reports';
import { startOfMonth, todayIST } from '@/lib/dates';
import { Avatar, Card, Empty, LinkButton, PageHeader, Pct, Stat, TableCard, Tabs } from '@/components/ui';
import { ClassDialog } from '@/components/forms/StaffForms';
import { AllocateDialog } from '@/components/forms/AllocateForm';
import { ConfirmButton } from '@/components/Modal';
import { TimetableGrid } from '@/components/timetable/Grid';
import { deleteClassAction, removeAllocationAction } from '@/app/actions';

export default async function ClassPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  await requireManagerPage();
  const db = await getDb();
  let c;
  try { c = await getClass(db, Number(id)); } catch (e) { if (e instanceof AppError) notFound(); throw e; }
  const today = todayIST();
  const tab = sp.tab === 'subjects' || sp.tab === 'timetable' ? sp.tab : 'students';
  const [teachers, allocs, settings, report] = await Promise.all([
    teacherOptions(db), classAllocations(db, c.id), getSettings(db), studentRangeReport(db, { from: startOfMonth(today), to: today, classId: c.id }),
  ]);
  const tOpts = teachers.map((t) => ({ value: t.id, label: t.name }));
  const withPct = report.filter((r) => r.pct !== null);
  const avg = withPct.length ? Math.round((withPct.reduce((a, r) => a + r.pct!, 0) / withPct.length) * 10) / 10 : null;
  const base = `/classes/${c.id}`;

  return (
    <>
      <PageHeader back={{ href: '/classes', label: 'Classes' }} title={className(c)}
        subtitle={`${c.classTeacherName ? `Class teacher: ${c.classTeacherName}` : 'No class teacher'}${c.room ? ` · Room ${c.room}` : ''}`}
        actions={<>
          <LinkButton href={`/attendance?class=${c.id}`} variant="secondary">Take attendance</LinkButton>
          <ClassDialog cls={c} teachers={tOpts} trigger="Edit" variant="secondary" />
          <ConfirmButton action={deleteClassAction} fields={{ id: c.id }} size="md" danger label="Delete" title={`Delete ${className(c)}?`} body="Only possible when no active students are in it. Its timetable and subject allocations are removed." confirmLabel="Delete class" />
        </>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Students" value={report.length} />
        <Stat label="Average attendance" value={avg === null ? '—' : `${avg}%`} hint="This month" />
        <Stat label="Below required" value={withPct.filter((r) => r.pct! < settings.minAttendancePct).length} hint={`Under ${settings.minAttendancePct}%`} tone={withPct.some((r) => r.pct! < settings.minAttendancePct) ? 'bad' : undefined} />
        <Stat label="Subjects" value={allocs.length} />
      </div>
      <Tabs active={tab} items={[
        { key: 'students', label: 'Students', href: base }, { key: 'subjects', label: 'Subjects', href: `${base}?tab=subjects` }, { key: 'timetable', label: 'Timetable', href: `${base}?tab=timetable` },
      ]} />

      {tab === 'students' && (
        <TableCard>
          {report.length === 0 ? <Empty title="No students in this class" action={<LinkButton href="/students" variant="secondary" size="sm">Go to students</LinkButton>}>Add students and choose this class.</Empty> : (
            <table className="table">
              <thead><tr><th>Roll</th><th>Student</th><th>Admission no.</th><th className="text-right">Absent</th><th>This month</th></tr></thead>
              <tbody>{report.map((r) => (
                <tr key={r.id}>
                  <td className="num w-14 text-muted">{r.rollNo ?? '—'}</td>
                  <td><Link href={`/students/${r.id}`} className="flex items-center gap-2.5 font-medium text-ink hover:underline"><Avatar name={r.name} size="sm" />{r.name}</Link></td>
                  <td className="font-mono text-[12.5px] text-muted">{r.admissionNo}</td>
                  <td className="num text-right">{r.absent}</td>
                  <td><Pct value={r.pct} threshold={settings.minAttendancePct} /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </TableCard>
      )}

      {tab === 'subjects' && <SubjectsTab classId={c.id} allocs={allocs} tOpts={tOpts} />}
      {tab === 'timetable' && <TimetableTab classId={c.id} allocs={allocs} tOpts={tOpts} days={settings.workingDays.filter((d) => d <= 6)} />}
    </>
  );
}

async function SubjectsTab({ classId, allocs, tOpts }: { classId: number; allocs: Awaited<ReturnType<typeof classAllocations>>; tOpts: { value: number; label: string }[] }) {
  const subjects = await listSubjects(await getDb());
  const free = subjects.filter((s) => !allocs.some((a) => a.subjectId === s.id)).map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }));
  return (
    <TableCard title="Subject allocation" description="Which subjects this class studies and who teaches each"
      actions={free.length > 0 ? <AllocateDialog classId={classId} subjects={free} teachers={tOpts} variant="secondary" trigger={<><Plus className="size-4" /> Allocate</>} /> : subjects.length === 0 ? <LinkButton href="/subjects" variant="secondary" size="sm">Create subjects</LinkButton> : null}>
      {allocs.length === 0 ? <Empty title="No subjects allocated">Allocate subjects to build the timetable.</Empty> : (
        <table className="table">
          <thead><tr><th>Subject</th><th>Code</th><th>Teacher</th><th /></tr></thead>
          <tbody>{allocs.map((a) => (
            <tr key={a.id}>
              <td className="font-medium text-ink">{a.subjectName}</td>
              <td className="font-mono text-[12.5px] text-muted">{a.subjectCode}</td>
              <td>{a.teacherName ?? <span className="text-faint">Not assigned</span>}</td>
              <td className="text-right"><div className="flex justify-end gap-3">
                <AllocateDialog classId={classId} subjects={[]} teachers={tOpts} current={{ subjectId: a.subjectId, teacherId: a.teacherId }} variant="link" trigger="Change teacher" />
                <ConfirmButton action={removeAllocationAction} fields={{ id: a.id }} variant="link" danger label={<span className="text-muted">Remove</span>} title={`Remove ${a.subjectName}?`} body="Timetable entries already placed are kept until you clear them." confirmLabel="Remove" />
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </TableCard>
  );
}

async function TimetableTab({ classId, allocs, tOpts, days }: { classId: number; allocs: Awaited<ReturnType<typeof classAllocations>>; tOpts: { value: number; label: string }[]; days: number[] }) {
  const db = await getDb();
  const [periods, entries] = await Promise.all([listPeriods(db), classTimetable(db, classId)]);
  return (
    <Card padded={false} title="Weekly timetable" description="Click a cell to set the subject and teacher" actions={<LinkButton href="/timetable?tab=periods" variant="secondary" size="sm">Bell schedule</LinkButton>}>
      <TimetableGrid periods={periods} entries={entries} mode="class" days={days}
        edit={{ classId, subjects: allocs.map((a) => ({ value: a.subjectId, label: a.subjectName, teacherId: a.teacherId })), teachers: tOpts }} />
    </Card>
  );
}
