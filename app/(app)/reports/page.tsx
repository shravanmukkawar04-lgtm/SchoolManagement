import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ClipboardList, Download, Plane, UserCheck, UserX } from 'lucide-react';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { getSettings } from '@/lib/services/settings';
import { dailyTrend } from '@/lib/services/reports';
import { className } from '@/lib/services/academics';
import { formatDate, todayIST } from '@/lib/dates';
import { resolveReport, runReport } from '@/lib/reports/query';
import { Badge, Card, Empty, PageHeader, Pct, Stat, TableCard, Tabs, btnClass } from '@/components/ui';
import { FilterBar, FilterSelect } from '@/components/FilterBar';
import { TrendBars } from '@/components/charts';

export const metadata = { title: 'Reports' };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (user.role === 'parent') redirect('/');
  const actor = actorOf(user);
  const db = await getDb();
  const s = await getSettings(db);
  const today = todayIST();
  const r = await resolveReport(db, actor, sp, today, s.minAttendancePct);
  const out = await runReport(db, r);
  const scope = r.classId ? [r.classId] : r.scope;
  const trend = r.tab === 'students' || r.tab === 'low' ? await dailyTrend(db, r.from, r.to, scope) : [];

  const keep = { range: r.range === 'month' ? undefined : r.range, from: r.range === 'custom' ? r.from : undefined, to: r.range === 'custom' ? r.to : undefined, class: r.classId ? String(r.classId) : undefined, date: r.tab === 'daily' && r.date !== today ? r.date : undefined };
  const href = (o: Record<string, string | undefined>) => { const p = new URLSearchParams(Object.entries({ ...keep, ...o }).filter(([, v]) => v) as [string, string][]); return `/reports${p.size ? `?${p}` : ''}`; };
  const csv = `/api/reports?${new URLSearchParams(Object.entries({ tab: r.tab, ...keep }).filter(([, v]) => v) as [string, string][])}`;
  const period = `${formatDate(r.from)} – ${formatDate(r.to)}`;

  return (
    <>
      <PageHeader title="Reports" subtitle="Daily, weekly and monthly attendance, with percentages"
        actions={<a href={csv} className={btnClass('secondary')}><Download className="size-4" /> Export CSV</a>} />
      <Tabs active={r.tab} items={[
        { key: 'daily', label: 'Daily', href: href({ tab: undefined }) },
        { key: 'students', label: 'Students', href: href({ tab: 'students' }) },
        { key: 'low', label: `Below ${s.minAttendancePct}%`, href: href({ tab: 'low' }) },
        ...(r.manager ? [{ key: 'staff', label: 'Staff', href: href({ tab: 'staff' }) }] : []),
      ]} />
      <FilterBar>
        <input type="hidden" name="tab" value={r.tab === 'daily' ? '' : r.tab} />
        {r.tab === 'daily' ? (
          <input type="date" name="date" defaultValue={r.date} max={today} aria-label="Date" className="input w-auto" />
        ) : (
          <>
            <select name="range" defaultValue={r.range} aria-label="Period" className="input w-auto">
              <option value="week">This week</option><option value="month">This month</option><option value="last-month">Last month</option><option value="custom">Custom range</option>
            </select>
            {r.range === 'custom' && <>
              <input type="date" name="from" defaultValue={r.from} max={today} aria-label="From" className="input w-auto" />
              <span className="text-muted">to</span>
              <input type="date" name="to" defaultValue={r.to} max={today} aria-label="To" className="input w-auto" />
            </>}
          </>
        )}
        {r.tab !== 'staff' && <FilterSelect name="class" defaultValue={r.classId ? String(r.classId) : ''} all={r.manager ? 'All classes' : 'My classes'} options={r.classes} />}
      </FilterBar>

      {out.tab === 'daily' && (() => {
        const t = out.rows.reduce((a, c) => ({ p: a.p + c.present + c.late, h: a.h + c.halfDay, l: a.l + c.leave, ab: a.ab + c.absent, m: a.m + (c.marked ? 1 : 0) }), { p: 0, h: 0, l: 0, ab: 0, m: 0 });
        return (
          <>
            <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="Present (incl. late)" icon={<UserCheck />} accent="green" value={t.p} /><Stat label="Absent" icon={<UserX />} accent="rose" value={t.ab} tone={t.ab ? 'bad' : undefined} />
              <Stat label="On leave" icon={<Plane />} accent="violet" value={t.l} /><Stat label="Registers taken" icon={<ClipboardList />} accent="blue" value={`${t.m}/${out.rows.length}`} />
            </div>
            <TableCard title={formatDate(r.date)}>
              {out.rows.length === 0 ? <Empty title="No classes" /> : (
                <table className="table">
                  <thead><tr><th>Class</th><th className="text-right">Strength</th><th className="text-right">Present</th><th className="text-right">Late</th><th className="text-right">Half day</th><th className="text-right">Leave</th><th className="text-right">Absent</th><th>Attendance</th></tr></thead>
                  <tbody>{out.rows.map((c) => (
                    <tr key={c.id}>
                      <td className="font-medium text-ink">{className(c)}</td>
                      <td className="num text-right">{c.strength}</td>
                      <td className="num text-right">{c.present}</td><td className="num text-right">{c.late}</td><td className="num text-right">{c.halfDay}</td>
                      <td className="num text-right">{c.leave}</td><td className="num text-right">{c.absent}</td>
                      <td>{c.marked ? <Pct value={c.pct} threshold={s.minAttendancePct} /> : <Badge tone="amber">Not taken</Badge>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </TableCard>
          </>
        );
      })()}

      {(out.tab === 'students' || out.tab === 'low') && (
        <>
          <Card title="Daily attendance" description={period} className="mb-6"><TrendBars data={trend} threshold={s.minAttendancePct} /></Card>
          <TableCard title={out.tab === 'low' ? `Students below ${s.minAttendancePct}%` : 'Students'} description={`${period} · late counts as present, half day as half`}>
            {out.rows.length === 0 ? <Empty title={out.tab === 'low' ? 'Nobody below the required attendance' : 'No students'} /> : (
              <table className="table">
                <thead><tr><th>Student</th><th>Class</th><th className="text-right">Days</th><th className="text-right">Present</th><th className="text-right">Late</th><th className="text-right">Half</th><th className="text-right">Leave</th><th className="text-right">Absent</th><th>Attendance</th></tr></thead>
                <tbody>{out.rows.map((x) => (
                  <tr key={x.id}>
                    <td><Link href={`/students/${x.id}`} className="font-medium text-ink hover:underline">{x.name}</Link><span className="ml-2 font-mono text-[11.5px] text-faint">{x.admissionNo}</span></td>
                    <td className="text-muted">{x.className ? className({ name: x.className, section: x.section ?? '' }) : '—'}</td>
                    <td className="num text-right">{x.days}</td><td className="num text-right">{x.present}</td><td className="num text-right">{x.late}</td>
                    <td className="num text-right">{x.halfDay}</td><td className="num text-right">{x.leave}</td><td className="num text-right">{x.absent}</td>
                    <td><Pct value={x.pct} threshold={s.minAttendancePct} /></td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </TableCard>
        </>
      )}

      {out.tab === 'staff' && (
        <TableCard title="Staff" description={period}>
          {out.rows.length === 0 ? <Empty title="No staff" /> : (
            <table className="table">
              <thead><tr><th>Staff member</th><th>Department</th><th className="text-right">Days</th><th className="text-right">Present</th><th className="text-right">Late</th><th className="text-right">Half</th><th className="text-right">Leave</th><th className="text-right">Absent</th><th>Attendance</th></tr></thead>
              <tbody>{out.rows.map((x) => (
                <tr key={x.id}>
                  <td><Link href={`/staff/${x.id}`} className="font-medium text-ink hover:underline">{x.name}</Link><p className="text-[12px] text-muted">{x.designation}</p></td>
                  <td className="text-muted">{x.departmentName ?? '—'}</td>
                  <td className="num text-right">{x.days}</td><td className="num text-right">{x.present}</td><td className="num text-right">{x.late}</td>
                  <td className="num text-right">{x.halfDay}</td><td className="num text-right">{x.leave}</td><td className="num text-right">{x.absent}</td>
                  <td><Pct value={x.pct} /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </TableCard>
      )}
    </>
  );
}
