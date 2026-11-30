import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { isManager } from '@/lib/services/access';
import { LEAVE_TYPE_LABEL, listLeaves } from '@/lib/services/leaves';
import { listStudents } from '@/lib/services/students';
import { className } from '@/lib/services/academics';
import { daysBetween, formatDate, formatDateTime, todayIST } from '@/lib/dates';
import { LEAVE_STATUSES, type LeaveStatus } from '@/lib/db/schema';
import { Badge, Empty, PageHeader, TableCard, Tabs } from '@/components/ui';
import { LeaveStatusBadge } from '@/components/status';
import { ApplyLeaveDialog, ReviewLeaveDialog } from '@/components/forms/LeaveForms';
import { ConfirmButton } from '@/components/Modal';
import { cancelLeaveAction } from '@/app/actions';

export const metadata = { title: 'Leave' };

export default async function LeavesPage({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string; apply?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const actor = actorOf(user);
  const db = await getDb();
  const status = (LEAVE_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as LeaveStatus) : undefined;
  const kind = sp.kind === 'student' || sp.kind === 'staff' ? sp.kind : undefined;
  const [rows, students] = await Promise.all([listLeaves(db, actor, { status, kind }), listStudents(db, actor)]);
  const studentOpts = students.map((s) => ({ value: s.student.id, label: `${s.student.name}${s.className ? ` · ${className({ name: s.className, section: s.section ?? '' })}` : ''}` }));
  const q = (o: Record<string, string | undefined>) => { const p = new URLSearchParams(Object.entries({ status, kind, ...o }).filter(([, v]) => v) as [string, string][]); return `/leaves${p.size ? `?${p}` : ''}`; };
  const applyFor = Number(sp.apply) || undefined;

  return (
    <>
      <PageHeader title="Leave" subtitle={actor.role === 'parent' ? 'Leave requests for your children' : 'Student and staff leave applications, approvals and rejections'}
        actions={<ApplyLeaveDialog students={studentOpts} canSelf={!!actor.staffId} defaultStudent={applyFor} openInitially={!!applyFor} today={todayIST()} />} />
      <Tabs active={status ?? 'all'} items={[{ key: 'all', label: 'All', href: q({ status: undefined }) }, ...LEAVE_STATUSES.map((s) => ({ key: s, label: s[0].toUpperCase() + s.slice(1), href: q({ status: s }) }))]} />
      {actor.role !== 'parent' && (
        <div className="mb-4 flex gap-1">
          {[['', 'Everyone'], ['student', 'Students'], ['staff', 'Staff']].map(([k, l]) => (
            <a key={k} href={q({ kind: k || undefined })} className={`h-8 rounded-full border px-3 text-[13px] leading-[30px] ${(kind ?? '') === k ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:text-ink'}`}>{l}</a>
          ))}
        </div>
      )}
      <TableCard>
        {rows.length === 0 ? <Empty title="No leave requests">{status ? 'Nothing with this status.' : 'Requests you can see will appear here.'}</Empty> : (<>
          <ul className="divide-y divide-line sm:hidden">
            {rows.map((r) => {
              const l = r.leave;
              const n = daysBetween(l.fromDate, l.toDate) + 1;
              const who = r.studentName ?? r.staffName ?? '—';
              const dates = l.fromDate === l.toDate ? formatDate(l.fromDate) : `${formatDate(l.fromDate)} – ${formatDate(l.toDate)}`;
              return (
                <li key={l.id} className="space-y-2 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{who}</p>
                      <p className="text-[12px] text-muted">{l.studentId ? `Student${r.className ? ` · ${className({ name: r.className, section: r.section ?? '' })}` : ''}` : 'Staff'}</p>
                    </div>
                    <LeaveStatusBadge status={l.status} />
                  </div>
                  <p className="text-[13px] text-ink">{dates} <span className="text-muted">· {n} day{n === 1 ? '' : 's'} · {LEAVE_TYPE_LABEL[l.leaveType]}</span></p>
                  <p className="text-[13px] text-muted">{l.reason}</p>
                  {l.reviewNote && <p className="text-[12px] text-faint">Note: {l.reviewNote}</p>}
                  {l.reviewedAt && <p className="text-[11.5px] text-muted">{l.status === 'approved' ? 'Approved' : 'Decided'} by {r.reviewedByName} · {formatDateTime(l.reviewedAt)}</p>}
                  {r.canDecide ? <ReviewLeaveDialog id={l.id} who={who} dates={dates} />
                    : r.canCancel ? <ConfirmButton action={cancelLeaveAction} fields={{ id: l.id }} label="Withdraw" title="Withdraw this request?" body="It will be marked as cancelled." confirmLabel="Withdraw" danger /> : null}
                </li>
              );
            })}
          </ul>
          <div className="hidden sm:block">
          <table className="table">
            <thead><tr><th>Who</th><th>Dates</th><th>Type</th><th>Reason</th><th>Status</th><th /></tr></thead>
            <tbody>{rows.map((r) => {
              const l = r.leave;
              const n = daysBetween(l.fromDate, l.toDate) + 1;
              const who = r.studentName ?? r.staffName ?? '—';
              const dates = l.fromDate === l.toDate ? formatDate(l.fromDate) : `${formatDate(l.fromDate)} – ${formatDate(l.toDate)}`;
              return (
                <tr key={l.id}>
                  <td>
                    <p className="font-medium text-ink">{who}</p>
                    <p className="text-[12px] text-muted">{l.studentId ? `Student${r.className ? ` · ${className({ name: r.className, section: r.section ?? '' })}` : ''}` : 'Staff'} · by {r.appliedByName ?? '—'}</p>
                  </td>
                  <td><p className="num">{dates}</p><p className="text-[12px] text-muted">{n} day{n === 1 ? '' : 's'}</p></td>
                  <td><Badge>{LEAVE_TYPE_LABEL[l.leaveType]}</Badge></td>
                  <td className="max-w-[260px]"><p className="line-clamp-2 text-muted">{l.reason}</p>{l.reviewNote && <p className="mt-1 line-clamp-2 text-[12px] text-faint">Note: {l.reviewNote}</p>}</td>
                  <td>
                    <LeaveStatusBadge status={l.status} />
                    {l.reviewedAt && <p className="mt-1 text-[11.5px] text-muted">{r.reviewedByName} · {formatDateTime(l.reviewedAt)}</p>}
                  </td>
                  <td className="text-right">
                    {r.canDecide ? <ReviewLeaveDialog id={l.id} who={who} dates={dates} />
                      : r.canCancel ? <ConfirmButton action={cancelLeaveAction} fields={{ id: l.id }} label="Withdraw" title="Withdraw this request?" body="It will be marked as cancelled." confirmLabel="Withdraw" danger /> : null}
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
          </div>
        </>)}
      </TableCard>
      {isManager(actor) && <p className="mt-3 text-[12.5px] text-muted">Student leave can be decided by the class teacher, principal or admin. Staff leave by the principal or admin.</p>}
    </>
  );
}
