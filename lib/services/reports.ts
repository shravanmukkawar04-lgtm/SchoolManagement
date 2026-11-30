import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { classes, departments, staff, staffAttendance, studentAttendance, students } from '../db/schema';
import { calendarFor } from './calendar';

export type Counts = { present: number; absent: number; late: number; halfDay: number; leave: number };

/**
 * Attendance percentage over the days that were recorded.
 * Present and late count as a full day, half day as half, absent and leave as zero.
 */
export function attendancePct(c: Counts): number | null {
  const total = c.present + c.absent + c.late + c.halfDay + c.leave;
  if (!total) return null;
  return Math.round(((c.present + c.late + c.halfDay * 0.5) / total) * 1000) / 10;
}

const countCols = (status: typeof studentAttendance.status | typeof staffAttendance.status, leaveValue: string) => ({
  present: sql<number>`count(*) filter (where ${status} = 'present')::int`,
  absent: sql<number>`count(*) filter (where ${status} = 'absent')::int`,
  late: sql<number>`count(*) filter (where ${status} = 'late')::int`,
  halfDay: sql<number>`count(*) filter (where ${status} = 'half_day')::int`,
  leave: sql<number>`count(*) filter (where ${status} = ${leaveValue})::int`,
});

/** For one day: each class with its counts and whether attendance was taken. */
export async function dailyClassSummary(db: Tx, date: string, classIds?: number[]) {
  const cls = await db.select({
    id: classes.id, name: classes.name, section: classes.section,
    strength: sql<number>`(select count(*)::int from students s where s.class_id = "classes"."id" and s.active)`,
  }).from(classes).where(classIds ? (classIds.length ? inArray(classes.id, classIds) : sql`false`) : undefined)
    .orderBy(sql`length(${classes.name})`, asc(classes.name), asc(classes.section));
  const counts = await db.select({ classId: studentAttendance.classId, ...countCols(studentAttendance.status, 'leave') })
    .from(studentAttendance).where(eq(studentAttendance.date, date)).groupBy(studentAttendance.classId);
  const by = new Map(counts.map((c) => [c.classId, c]));
  return cls.map((c) => {
    const k = by.get(c.id);
    const n: Counts = k ? { present: k.present, absent: k.absent, late: k.late, halfDay: k.halfDay, leave: k.leave } : { present: 0, absent: 0, late: 0, halfDay: 0, leave: 0 };
    const recorded = n.present + n.absent + n.late + n.halfDay + n.leave;
    // A register filled only by approved leave has not really been taken yet.
    const marked = recorded > n.leave;
    return { ...c, ...n, marked, pct: marked ? attendancePct(n) : null };
  });
}

export type StudentRow = Awaited<ReturnType<typeof studentRangeReport>>[number];

/** Per student, the counts and percentage between two dates. */
export async function studentRangeReport(db: Tx, opts: { from: string; to: string; classId?: number; classIds?: number[]; studentIds?: number[] }) {
  const rows = await db.select({
    id: students.id, name: students.name, admissionNo: students.admissionNo, rollNo: students.rollNo,
    classId: classes.id, className: classes.name, section: classes.section,
    ...countCols(studentAttendance.status, 'leave'),
  }).from(students)
    .leftJoin(classes, eq(classes.id, students.classId))
    .leftJoin(studentAttendance, and(eq(studentAttendance.studentId, students.id), gte(studentAttendance.date, opts.from), lte(studentAttendance.date, opts.to)))
    .where(and(
      eq(students.active, true),
      opts.classId ? eq(students.classId, opts.classId) : undefined,
      opts.classIds ? (opts.classIds.length ? inArray(students.classId, opts.classIds) : sql`false`) : undefined,
      opts.studentIds ? (opts.studentIds.length ? inArray(students.id, opts.studentIds) : sql`false`) : undefined,
    ))
    .groupBy(students.id, classes.id)
    .orderBy(asc(classes.name), asc(classes.section), sql`${students.rollNo} nulls last`, asc(students.name));
  return rows.map((r) => ({ ...r, days: r.present + r.absent + r.late + r.halfDay + r.leave, pct: attendancePct(r) }));
}

/** Students under the threshold (only those with at least one recorded day). */
export async function lowAttendance(db: Tx, opts: { from: string; to: string; threshold: number; classId?: number; classIds?: number[] }) {
  const rows = await studentRangeReport(db, opts);
  return rows.filter((r) => r.pct !== null && r.pct < opts.threshold).sort((a, b) => a.pct! - b.pct!);
}

/** Per staff member, the counts and percentage between two dates. */
export async function staffRangeReport(db: Tx, opts: { from: string; to: string; departmentId?: number }) {
  const rows = await db.select({
    id: staff.id, name: staff.name, empCode: staff.empCode, designation: staff.designation, departmentName: departments.name,
    ...countCols(staffAttendance.status, 'on_leave'),
  }).from(staff)
    .leftJoin(departments, eq(departments.id, staff.departmentId))
    .leftJoin(staffAttendance, and(eq(staffAttendance.staffId, staff.id), gte(staffAttendance.date, opts.from), lte(staffAttendance.date, opts.to)))
    .where(and(eq(staff.active, true), opts.departmentId ? eq(staff.departmentId, opts.departmentId) : undefined))
    .groupBy(staff.id, departments.id).orderBy(asc(staff.name));
  return rows.map((r) => ({ ...r, days: r.present + r.absent + r.late + r.halfDay + r.leave, pct: attendancePct(r) }));
}

/** Overall student attendance for each school day in the range. */
export async function dailyTrend(db: Tx, from: string, to: string, classIds?: number[]) {
  const [{ workingDays }, counts] = await Promise.all([
    calendarFor(db, from, to),
    db.select({ date: studentAttendance.date, ...countCols(studentAttendance.status, 'leave') }).from(studentAttendance)
      .where(and(gte(studentAttendance.date, from), lte(studentAttendance.date, to),
        classIds ? (classIds.length ? inArray(studentAttendance.classId, classIds) : sql`false`) : undefined))
      .groupBy(studentAttendance.date),
  ]);
  const by = new Map(counts.map((c) => [c.date, c]));
  return workingDays.map((date) => {
    const c = by.get(date);
    return { date, pct: c ? attendancePct(c) : null, present: c ? c.present + c.late : 0, absent: c?.absent ?? 0 };
  });
}
