import Link from 'next/link';
import { Plus } from 'lucide-react';
import { requireManagerPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { listDepartments, listStaff } from '@/lib/services/staff';
import { Avatar, Badge, Empty, LinkButton, PageHeader, TableCard, Tabs, phoneFmt } from '@/components/ui';
import { FilterBar, FilterSelect, SearchInput } from '@/components/FilterBar';
import { StaffDialog } from '@/components/forms/StaffForms';

export const metadata = { title: 'Staff' };

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ q?: string; dept?: string; type?: string; inactive?: string }> }) {
  const sp = await searchParams;
  await requireManagerPage();
  const db = await getDb();
  const [rows, depts] = await Promise.all([
    listStaff(db, { q: sp.q, departmentId: Number(sp.dept) || undefined, type: sp.type === 'teaching' || sp.type === 'non_teaching' ? sp.type : undefined, includeInactive: sp.inactive === '1' }),
    listDepartments(db),
  ]);
  const deptOpts = depts.map((d) => ({ value: d.id, label: d.name }));
  return (
    <>
      <PageHeader title="Staff" subtitle="Teaching and non-teaching staff, by department"
        actions={<StaffDialog departments={deptOpts} trigger={<><Plus className="size-4" /> Register staff</>} />} />
      <Tabs active="staff" items={[{ key: 'staff', label: 'All staff', href: '/staff' }, { key: 'departments', label: 'Departments', href: '/staff/departments' }]} />
      <FilterBar>
        <SearchInput defaultValue={sp.q} placeholder="Search name, code, designation…" />
        <FilterSelect name="dept" defaultValue={sp.dept} all="All departments" options={deptOpts} />
        <FilterSelect name="type" defaultValue={sp.type} all="All types" options={[{ value: 'teaching', label: 'Teaching' }, { value: 'non_teaching', label: 'Non-teaching' }]} />
        <FilterSelect name="inactive" defaultValue={sp.inactive} all="Active only" options={[{ value: '1', label: 'Include inactive' }]} />
      </FilterBar>
      <TableCard>
        {rows.length === 0 ? <Empty title="No staff found" action={depts.length === 0 ? <LinkButton href="/staff/departments" variant="secondary" size="sm">Set up departments</LinkButton> : undefined}>Register staff members to allocate classes and track attendance.</Empty> : (
          <table className="table">
            <thead><tr><th>Name</th><th>Code</th><th>Designation</th><th>Department</th><th>Class teacher</th><th>Phone</th><th>Login</th></tr></thead>
            <tbody>
              {rows.map(({ staff: s, departmentName, classTeacherOf, userEmail }) => (
                <tr key={s.id}>
                  <td><Link href={`/staff/${s.id}`} className="flex items-center gap-2.5 font-medium text-ink hover:underline"><Avatar name={s.name} size="sm" />{s.name}{!s.active && <Badge>Inactive</Badge>}</Link></td>
                  <td className="font-mono text-[12.5px] text-muted">{s.empCode}</td>
                  <td>{s.designation} {s.staffType === 'non_teaching' && <span className="text-muted">· Non-teaching</span>}</td>
                  <td className="text-muted">{departmentName ?? '—'}</td>
                  <td className="text-muted">{classTeacherOf ?? '—'}</td>
                  <td className="num text-muted">{phoneFmt(s.phone) || '—'}</td>
                  <td>{userEmail ? <Badge tone="green">Linked</Badge> : <span className="text-faint">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableCard>
      <p className="mt-3 text-[12.5px] text-muted">{rows.length} staff member{rows.length === 1 ? '' : 's'}</p>
    </>
  );
}
