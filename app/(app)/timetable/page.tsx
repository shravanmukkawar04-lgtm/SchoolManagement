import { redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { isManager } from '@/lib/services/access';
import { classAllocations, classTimetable, className, listClasses, listPeriods, teacherTimetable } from '@/lib/services/academics';
import { listStudents } from '@/lib/services/students';
import { teacherOptions } from '@/lib/services/staff';
import { getSettings } from '@/lib/services/settings';
import { formatTime } from '@/lib/dates';
import { Badge, Card, Empty, PageHeader, TableCard, Tabs } from '@/components/ui';
import { FilterBar, FilterSelect } from '@/components/FilterBar';
import { TimetableGrid } from '@/components/timetable/Grid';
import { PeriodDialog } from '@/components/forms/PeriodForm';
import { ConfirmButton } from '@/components/Modal';
import { deletePeriodAction } from '@/app/actions';

export const metadata = { title: 'Timetable' };

export default async function TimetablePage({ searchParams }: { searchParams: Promise<{ tab?: string; class?: string; teacher?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const actor = actorOf(user);
  const db = await getDb();
  const manager = isManager(actor);
  const [periods, settings, classes] = await Promise.all([listPeriods(db), getSettings(db), listClasses(db)]);
  const days = [...settings.workingDays].filter((d) => d <= 6).sort();
  const tab = manager && sp.tab === 'periods' ? 'periods' : manager && sp.tab === 'teacher' ? 'teacher' : 'class';

  if (tab === 'periods') {
    return (
      <>
        <Header manager tab={tab} />
        <TableCard title="Bell schedule" description="The same periods apply to every class" actions={<PeriodDialog trigger={<><Plus className="size-4" /> Add period</>} variant="secondary" />}>
          {periods.length === 0 ? <Empty title="No periods yet">Add the school's periods and breaks in order.</Empty> : (
            <table className="table">
              <thead><tr><th>Period</th><th>Time</th><th>Type</th><th /></tr></thead>
              <tbody>{periods.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium text-ink">{p.label}</td>
                  <td className="num text-muted">{formatTime(p.startTime)} – {formatTime(p.endTime)}</td>
                  <td>{p.isBreak ? <Badge tone="amber">Break</Badge> : <Badge>Class</Badge>}</td>
                  <td className="text-right"><div className="flex justify-end gap-3">
                    <PeriodDialog period={p} trigger="Edit" variant="link" />
                    <ConfirmButton action={deletePeriodAction} fields={{ id: p.id }} variant="link" danger label={<span className="text-muted">Delete</span>} title={`Delete ${p.label}?`} body="Every class's timetable entries in this period are removed too." confirmLabel="Delete" />
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </TableCard>
      </>
    );
  }

  if (tab === 'teacher' || (actor.role === 'teacher' && !sp.class)) {
    const teachers = manager ? await teacherOptions(db) : [];
    const staffId = manager ? Number(sp.teacher) || teachers[0]?.id : actor.staffId;
    const entries = staffId ? await teacherTimetable(db, staffId) : [];
    return (
      <>
        <Header manager={manager} tab="teacher" title={manager ? undefined : 'My timetable'} />
        {manager && <FilterBar><input type="hidden" name="tab" value="teacher" /><FilterSelect name="teacher" defaultValue={String(staffId ?? '')} all="Choose a teacher" options={teachers.map((t) => ({ value: t.id, label: t.name }))} /></FilterBar>}
        <Card padded={false}>{staffId ? <TimetableGrid periods={periods} entries={entries} mode="teacher" days={days} /> : <Empty title="No teacher selected" />}</Card>
      </>
    );
  }

  // Class view. Parents see their children's classes; teachers any class (read-only).
  let classOpts = classes.map((c) => ({ value: c.id, label: className(c) }));
  if (actor.role === 'parent') {
    const kids = await listStudents(db, actor);
    const ids = new Set(kids.map((k) => k.student.classId));
    classOpts = classOpts.filter((c) => ids.has(c.value));
  }
  if (!classOpts.length) return <><Header manager={manager} tab="class" /><Card><Empty title="No classes">{manager ? 'Create classes first.' : 'Nothing to show yet.'}</Empty></Card></>;
  const classId = Number(sp.class) && classOpts.some((c) => c.value === Number(sp.class)) ? Number(sp.class) : classOpts[0].value;
  if (sp.class && Number(sp.class) !== classId) redirect('/timetable');
  const [entries, allocs, teachers] = await Promise.all([
    classTimetable(db, classId), manager ? classAllocations(db, classId) : Promise.resolve([]), manager ? teacherOptions(db) : Promise.resolve([]),
  ]);
  return (
    <>
      <Header manager={manager} tab="class" />
      <FilterBar>
        <FilterSelect name="class" defaultValue={String(classId)} all="Choose a class" options={classOpts} />
        {manager && <span className="text-[12.5px] text-muted">Click or tap a slot to set the subject and teacher. A teacher cannot be in two classes at once.</span>}
      </FilterBar>
      <Card padded={false}>
        <TimetableGrid periods={periods} entries={entries} mode="class" days={days}
          edit={manager ? { classId, subjects: allocs.map((a) => ({ value: a.subjectId, label: a.subjectName, teacherId: a.teacherId })), teachers: teachers.map((t) => ({ value: t.id, label: t.name })) } : undefined} />
      </Card>
    </>
  );
}

function Header({ manager, tab, title }: { manager: boolean; tab: string; title?: string }) {
  return (
    <>
      <PageHeader title={title ?? 'Timetable'} subtitle="Weekly schedule of periods, subjects and teachers" />
      {manager && <Tabs active={tab} items={[
        { key: 'class', label: 'By class', href: '/timetable' },
        { key: 'teacher', label: 'By teacher', href: '/timetable?tab=teacher' },
        { key: 'periods', label: 'Bell schedule', href: '/timetable?tab=periods' },
      ]} />}
    </>
  );
}
