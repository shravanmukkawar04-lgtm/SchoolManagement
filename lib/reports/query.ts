import type { DB } from '../db';
import { addDays, endOfMonth, isValidDate, startOfMonth, startOfWeek } from '../dates';
import { isManager, type Actor } from '../services/access';
import { className, classesOfTeacher, listClasses } from '../services/academics';
import { dailyClassSummary, lowAttendance, staffRangeReport, studentRangeReport } from '../services/reports';

export type ReportTab = 'daily' | 'students' | 'staff' | 'low';
export type ReportParams = { tab?: string; range?: string; from?: string; to?: string; date?: string; class?: string };

/** Turns the query string into a concrete report request, limited to what the actor may see. */
export async function resolveReport(db: DB, actor: Actor, sp: ReportParams, today: string, threshold: number) {
  const manager = isManager(actor);
  const tab: ReportTab = sp.tab === 'students' || sp.tab === 'low' || (sp.tab === 'staff' && manager) ? (sp.tab as ReportTab) : 'daily';
  const range = sp.range === 'week' || sp.range === 'last-month' || sp.range === 'custom' ? sp.range : 'month';
  let from = startOfMonth(today), to = today;
  if (range === 'week') from = startOfWeek(today);
  if (range === 'last-month') { const lm = addDays(startOfMonth(today), -1); from = startOfMonth(lm); to = endOfMonth(lm); }
  if (range === 'custom' && sp.from && sp.to && isValidDate(sp.from) && isValidDate(sp.to) && sp.from <= sp.to) { from = sp.from; to = sp.to > today ? today : sp.to; }
  const date = sp.date && isValidDate(sp.date) && sp.date <= today ? sp.date : today;
  const classes = manager ? await listClasses(db) : await classesOfTeacher(db, actor.staffId);
  const allowed = classes.map((c) => c.id);
  const classId = Number(sp.class) && allowed.includes(Number(sp.class)) ? Number(sp.class) : undefined;
  const scope = manager ? undefined : allowed;
  return { tab, range, from, to, date, classId, classes: classes.map((c) => ({ value: c.id, label: className(c) })), scope, threshold, manager };
}

export async function runReport(db: DB, r: Awaited<ReturnType<typeof resolveReport>>) {
  const scopeIds = r.classId ? [r.classId] : r.scope;
  switch (r.tab) {
    case 'daily': return { tab: 'daily' as const, rows: await dailyClassSummary(db, r.date, scopeIds) };
    case 'students': return { tab: 'students' as const, rows: await studentRangeReport(db, { from: r.from, to: r.to, classIds: scopeIds }) };
    case 'low': return { tab: 'low' as const, rows: await lowAttendance(db, { from: r.from, to: r.to, threshold: r.threshold, classIds: scopeIds }) };
    case 'staff': return { tab: 'staff' as const, rows: await staffRangeReport(db, { from: r.from, to: r.to }) };
  }
}

const cls = (n: string | null, s: string | null) => (n ? className({ name: n, section: s ?? '' }) : '');
const pct = (p: number | null) => (p === null ? '' : String(p));

/** The report as CSV rows (first row is the header). */
export function toCsvRows(out: Awaited<ReturnType<typeof runReport>>): (string | number)[][] {
  switch (out.tab) {
    case 'daily':
      return [['Class', 'Strength', 'Present', 'Late', 'Half day', 'Leave', 'Absent', 'Taken', 'Attendance %'],
        ...out.rows.map((r) => [className(r), r.strength, r.present, r.late, r.halfDay, r.leave, r.absent, r.marked ? 'Yes' : 'No', pct(r.pct)])];
    case 'students':
    case 'low':
      return [['Admission no.', 'Roll', 'Name', 'Class', 'Days', 'Present', 'Late', 'Half day', 'Leave', 'Absent', 'Attendance %'],
        ...out.rows.map((r) => [r.admissionNo, r.rollNo ?? '', r.name, cls(r.className, r.section), r.days, r.present, r.late, r.halfDay, r.leave, r.absent, pct(r.pct)])];
    case 'staff':
      return [['Code', 'Name', 'Designation', 'Department', 'Days', 'Present', 'Late', 'Half day', 'On leave', 'Absent', 'Attendance %'],
        ...out.rows.map((r) => [r.empCode, r.name, r.designation, r.departmentName ?? '', r.days, r.present, r.late, r.halfDay, r.leave, r.absent, pct(r.pct)])];
  }
}

export function toCsv(rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // keep spreadsheet apps from running it as a formula
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(esc).join(',')).join('\r\n');
}
