import Link from 'next/link';
import { Plus } from 'lucide-react';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { isManager } from '@/lib/services/access';
import { listStudents } from '@/lib/services/students';
import { className, listClasses } from '@/lib/services/academics';
import { listParents } from '@/lib/services/users';
import { Avatar, Badge, Empty, PageHeader, TableCard, phoneFmt } from '@/components/ui';
import { FilterBar, FilterSelect, SearchInput } from '@/components/FilterBar';
import { StudentDialog } from '@/components/forms/StudentForm';

export const metadata = { title: 'Students' };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; class?: string; inactive?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const actor = actorOf(user);
  const db = await getDb();
  const manager = isManager(actor);
  const [rows, classes, parents] = await Promise.all([
    listStudents(db, actor, { q: sp.q, classId: Number(sp.class) || undefined, includeInactive: sp.inactive === '1' }),
    listClasses(db), manager ? listParents(db) : Promise.resolve([]),
  ]);
  const classOpts = classes.map((c) => ({ value: c.id, label: className(c) }));
  const parentOpts = parents.map((p) => ({ value: p.id, label: `${p.name} · ${p.email}` }));

  return (
    <>
      <PageHeader title={actor.role === 'parent' ? 'My children' : 'Students'} subtitle={manager ? 'Everyone enrolled in the school' : actor.role === 'teacher' ? 'Students in the classes you are class teacher of' : undefined}
        actions={manager && <StudentDialog classes={classOpts} parents={parentOpts} trigger={<><Plus className="size-4" /> Add student</>} />} />
      {actor.role !== 'parent' && (
        <FilterBar>
          <SearchInput defaultValue={sp.q} placeholder="Search name, admission no., guardian…" />
          <FilterSelect name="class" defaultValue={sp.class} all="All classes" options={manager ? classOpts : classOpts.filter((c) => rows.some((r) => r.student.classId === c.value))} />
          {manager && <FilterSelect name="inactive" defaultValue={sp.inactive} all="Active only" options={[{ value: '1', label: 'Include inactive' }]} />}
        </FilterBar>
      )}
      <TableCard>
        {rows.length === 0 ? (
          <Empty title="No students found">{manager ? 'Add a student, or change the filters.' : 'Nothing to show here yet.'}</Empty>
        ) : (
          <table className="table">
            <thead><tr><th>Student</th><th>Admission no.</th><th>Class</th><th>Roll</th><th>Guardian</th><th>Phone</th></tr></thead>
            <tbody>
              {rows.map(({ student: s, className: cn, section }) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/students/${s.id}`} className="flex items-center gap-2.5 font-medium text-ink hover:underline">
                      <Avatar name={s.name} size="sm" /> {s.name} {!s.active && <Badge>Inactive</Badge>}
                    </Link>
                  </td>
                  <td className="font-mono text-[12.5px] text-muted">{s.admissionNo}</td>
                  <td>{cn ? className({ name: cn, section: section ?? '' }) : <span className="text-faint">—</span>}</td>
                  <td className="num text-muted">{s.rollNo ?? '—'}</td>
                  <td className="text-muted">{s.guardianName ?? '—'}</td>
                  <td className="num text-muted">{phoneFmt(s.guardianPhone) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableCard>
      <p className="mt-3 text-[12.5px] text-muted">{rows.length} student{rows.length === 1 ? '' : 's'}</p>
    </>
  );
}
