import { Plus } from 'lucide-react';
import { requireManagerPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { listSubjects } from '@/lib/services/academics';
import { Empty, PageHeader, TableCard } from '@/components/ui';
import { SubjectDialog } from '@/components/forms/StaffForms';
import { ConfirmButton } from '@/components/Modal';
import { deleteSubjectAction } from '@/app/actions';

export const metadata = { title: 'Subjects' };

export default async function SubjectsPage() {
  await requireManagerPage();
  const subjects = await listSubjects(await getDb());
  return (
    <>
      <PageHeader title="Subjects" subtitle="Subjects taught in the school. Allocate them to classes from each class page." actions={<SubjectDialog trigger={<><Plus className="size-4" /> New subject</>} />} />
      <TableCard>
        {subjects.length === 0 ? <Empty title="No subjects yet">Add subjects like Mathematics, Science or English.</Empty> : (
          <table className="table">
            <thead><tr><th>Subject</th><th>Code</th><th className="text-right">Classes</th><th /></tr></thead>
            <tbody>{subjects.map((s) => (
              <tr key={s.id}>
                <td className="font-medium text-ink">{s.name}</td>
                <td className="font-mono text-[12.5px] text-muted">{s.code}</td>
                <td className="num text-right">{s.classCount}</td>
                <td className="text-right"><div className="flex justify-end gap-3">
                  <SubjectDialog subject={s} trigger="Edit" variant="link" />
                  <ConfirmButton action={deleteSubjectAction} fields={{ id: s.id }} variant="link" danger label={<span className="text-muted">Delete</span>} title={`Delete ${s.name}?`} body="It is removed from every class and timetable." confirmLabel="Delete" />
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </TableCard>
    </>
  );
}
