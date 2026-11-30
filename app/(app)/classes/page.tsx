import Link from 'next/link';
import { Plus } from 'lucide-react';
import { requireManagerPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { className, listClasses } from '@/lib/services/academics';
import { teacherOptions } from '@/lib/services/staff';
import { Card, Empty, PageHeader } from '@/components/ui';
import { ClassDialog } from '@/components/forms/StaffForms';

export const metadata = { title: 'Classes' };

export default async function ClassesPage() {
  await requireManagerPage();
  const db = await getDb();
  const [classes, teachers] = await Promise.all([listClasses(db), teacherOptions(db)]);
  const tOpts = teachers.map((t) => ({ value: t.id, label: t.name }));
  return (
    <>
      <PageHeader title="Classes" subtitle="Classes and sections, their class teachers and subjects" actions={<ClassDialog teachers={tOpts} trigger={<><Plus className="size-4" /> New class</>} />} />
      {classes.length === 0 ? <Card><Empty title="No classes yet">Create classes like “Grade 5 – A” and assign a class teacher.</Empty></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((c) => (
            <Link key={c.id} href={`/classes/${c.id}`} className="group rounded-lg border border-line bg-white p-5 transition-all hover:border-line-strong hover:shadow-[0_2px_10px_rgba(0,0,0,0.04)]">
              <div className="flex items-start justify-between">
                <p className="text-[16px] font-semibold tracking-tight text-ink">{className(c)}</p>
                {c.room && <span className="text-[12px] text-muted">Room {c.room}</span>}
              </div>
              <p className="mt-1 text-[13px] text-muted">{c.classTeacherName ? `Class teacher: ${c.classTeacherName}` : 'No class teacher'}</p>
              <div className="mt-5 flex gap-6 border-t border-line pt-4 text-[13px]">
                <span><span className="num font-semibold text-ink">{c.studentCount}</span> <span className="text-muted">students</span></span>
                <span><span className="num font-semibold text-ink">{c.subjectCount}</span> <span className="text-muted">subjects</span></span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
