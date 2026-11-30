import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../db';
import { classes, departments, leaveRequests, staff, staffAttendance, STAFF_STATUSES, STUDENT_STATUSES, studentAttendance, type StaffStatus, type StudentStatus } from '../db/schema';
import { daysBetween, isValidDate, isValidTime, nowTimeIST, todayIST } from '../dates';
import { AppError, forbidden, notFound } from '../errors';
import { isManager, requireManager, type Actor } from './access';
import { classesOfTeacher } from './academics';
import { isWorkingDay } from './calendar';
import { getSettings } from './settings';
import { classRoster } from './students';

/** How many days back a class teacher may still correct attendance. Managers have no limit. */
export const TEACHER_EDIT_DAYS = 7;

export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = { present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half day', leave: 'Leave' };
export const STAFF_STATUS_LABEL: Record<StaffStatus, string> = { present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half day', on_leave: 'On leave' };

export async function canMarkClass(db: Tx, actor: Actor, classId: number) {
  if (isManager(actor)) return true;
  if (actor.role !== 'teacher') return false;
  return (await classesOfTeacher(db, actor.staffId)).some((c) => c.id === classId);
}

/** Checks a date can take attendance: a valid, past-or-today school day within the actor's edit window. */
async function checkMarkableDate(db: Tx, actor: Actor, date: string, today: string) {
  if (!isValidDate(date)) throw new AppError('Choose a valid date');
  if (date > today) throw new AppError('Attendance cannot be marked for a future date');
  if (!isManager(actor) && daysBetween(date, today) > TEACHER_EDIT_DAYS) {
    throw new AppError(`Attendance older than ${TEACHER_EDIT_DAYS} days can only be changed by the principal or admin`);
  }
  const day = await isWorkingDay(db, date);
  if (!day.working) throw new AppError(`${date} is not a school day (${day.reason})`);
}

/** Approved leave covering a date, by person. */
async function approvedLeaveOn(db: Tx, date: string, kind: 'student' | 'staff') {
  const rows = await db.select({ studentId: leaveRequests.studentId, staffId: leaveRequests.staffId }).from(leaveRequests)
    .where(and(eq(leaveRequests.status, 'approved'), lte(leaveRequests.fromDate, date), gte(leaveRequests.toDate, date),
      kind === 'student' ? sql`${leaveRequests.studentId} is not null` : sql`${leaveRequests.staffId} is not null`));
  return new Set(rows.map((r) => (kind === 'student' ? r.studentId : r.staffId)!));
}

/* ---------- Students ---------- */

/** The class register for one day: every active student with what was recorded (or null). */
export async function classRegister(db: Tx, actor: Actor, classId: number, date: string) {
  if (!(await canMarkClass(db, actor, classId))) throw forbidden();
  const [cls] = await db.select().from(classes).where(eq(classes.id, classId));
  if (!cls) throw notFound('Class');
  const [roster, recs, onLeave, day] = await Promise.all([
    classRoster(db, classId),
    db.select().from(studentAttendance).where(and(eq(studentAttendance.date, date), eq(studentAttendance.classId, classId))),
    approvedLeaveOn(db, date, 'student'),
    isWorkingDay(db, date),
  ]);
  const byStudent = new Map(recs.map((r) => [r.studentId, r]));
  const rows = roster.map((s) => ({ student: s, status: byStudent.get(s.id)?.status ?? null, remark: byStudent.get(s.id)?.remark ?? null, onLeave: onLeave.has(s.id) }));
  return { cls, day, rows, marked: recs.length > 0 };
}

const entrySchema = z.object({
  studentId: z.number().int().positive(),
  status: z.enum(STUDENT_STATUSES),
  remark: z.string().max(200).nullish(),
});

/** Saves the register for a class and day. Every student in the class must have a status. */
export async function markClassAttendance(db: Tx, actor: Actor, classId: number, date: string, entries: unknown, today = todayIST()) {
  if (!(await canMarkClass(db, actor, classId))) throw forbidden();
  await checkMarkableDate(db, actor, date, today);
  const parsed = z.array(entrySchema).safeParse(entries);
  if (!parsed.success) throw new AppError('Some attendance entries are not valid');
  const roster = await classRoster(db, classId);
  const ids = new Set(roster.map((s) => s.id));
  const given = new Map(parsed.data.map((e) => [e.studentId, e]));
  for (const id of given.keys()) if (!ids.has(id)) throw new AppError('A student in the list is not in this class');
  const missing = roster.filter((s) => !given.has(s.id));
  if (missing.length) throw new AppError(`Mark all students before saving (${missing.length} left: ${missing.slice(0, 3).map((s) => s.name).join(', ')}${missing.length > 3 ? '…' : ''})`);
  if (!roster.length) throw new AppError('This class has no students');
  const values = [...given.values()].map((e) => ({
    studentId: e.studentId, classId, date, status: e.status, remark: e.remark?.trim() || null, markedBy: actor.id,
  }));
  await db.insert(studentAttendance).values(values).onConflictDoUpdate({
    target: [studentAttendance.studentId, studentAttendance.date],
    set: { status: sql`excluded.status`, remark: sql`excluded.remark`, classId: sql`excluded.class_id`, markedBy: sql`excluded.marked_by`, updatedAt: sql`now()` },
  });
  return { saved: values.length };
}

/* ---------- Staff ---------- */

export async function staffRegister(db: Tx, actor: Actor, date: string) {
  requireManager(actor);
  const [list, recs, onLeave, day] = await Promise.all([
    db.select({ staff, departmentName: departments.name }).from(staff).leftJoin(departments, eq(departments.id, staff.departmentId))
      .where(eq(staff.active, true)).orderBy(asc(staff.name)),
    db.select().from(staffAttendance).where(eq(staffAttendance.date, date)),
    approvedLeaveOn(db, date, 'staff'),
    isWorkingDay(db, date),
  ]);
  const by = new Map(recs.map((r) => [r.staffId, r]));
  return {
    day, marked: recs.length > 0,
    rows: list.map((r) => ({ ...r, record: by.get(r.staff.id) ?? null, onLeave: onLeave.has(r.staff.id) })),
  };
}

const staffEntrySchema = z.object({
  staffId: z.number().int().positive(),
  status: z.enum(STAFF_STATUSES),
  checkIn: z.string().refine(isValidTime).nullish(),
  checkOut: z.string().refine(isValidTime).nullish(),
});

/** The principal/admin marks or corrects staff attendance for a day. Entries left out are untouched. */
export async function markStaffAttendance(db: Tx, actor: Actor, date: string, entries: unknown, today = todayIST()) {
  requireManager(actor);
  await checkMarkableDate(db, actor, date, today);
  const parsed = z.array(staffEntrySchema).safeParse(entries);
  if (!parsed.success) throw new AppError('Some attendance entries are not valid (check the times)');
  if (!parsed.data.length) throw new AppError('Nothing to save');
  for (const e of parsed.data) {
    if (e.checkIn && e.checkOut && e.checkOut.slice(0, 5) <= e.checkIn.slice(0, 5)) throw new AppError('Check-out must be after check-in');
  }
  const ids = parsed.data.map((e) => e.staffId);
  const known = await db.select({ id: staff.id }).from(staff).where(and(inArray(staff.id, ids), eq(staff.active, true)));
  if (known.length !== new Set(ids).size) throw new AppError('A staff member in the list is not active');
  const noTimes = (s: StaffStatus) => s === 'absent' || s === 'on_leave';
  await db.insert(staffAttendance).values(parsed.data.map((e) => ({
    staffId: e.staffId, date, status: e.status,
    checkIn: noTimes(e.status) ? null : e.checkIn ?? null, checkOut: noTimes(e.status) ? null : e.checkOut ?? null, markedBy: actor.id,
  }))).onConflictDoUpdate({
    target: [staffAttendance.staffId, staffAttendance.date],
    set: { status: sql`excluded.status`, checkIn: sql`excluded.check_in`, checkOut: sql`excluded.check_out`, markedBy: sql`excluded.marked_by`, updatedAt: sql`now()` },
  });
  return { saved: parsed.data.length };
}

export async function myStaffToday(db: Tx, actor: Actor, today = todayIST()) {
  if (!actor.staffId) return null;
  const [r] = await db.select().from(staffAttendance).where(and(eq(staffAttendance.staffId, actor.staffId), eq(staffAttendance.date, today)));
  return r ?? null;
}

/** A staff member checks in. After the "late after" time in settings, they are marked late. */
export async function checkIn(db: Tx, actor: Actor, now = new Date()) {
  if (!actor.staffId) throw new AppError('Your login is not linked to a staff record. Ask the admin to link it.');
  const date = todayIST(now);
  const time = nowTimeIST(now);
  const day = await isWorkingDay(db, date);
  if (!day.working) throw new AppError(`Today is not a school day (${day.reason})`);
  const existing = await myStaffToday(db, actor, date);
  if (existing?.checkIn) throw new AppError('You have already checked in today');
  if (existing?.status === 'on_leave' || (await approvedLeaveOn(db, date, 'staff')).has(actor.staffId)) throw new AppError('You are on approved leave today');
  const s = await getSettings(db);
  const status: StaffStatus = time > s.staffLateAfter.slice(0, 5) ? 'late' : 'present';
  const [r] = await db.insert(staffAttendance).values({ staffId: actor.staffId, date, status, checkIn: time, markedBy: actor.id })
    .onConflictDoUpdate({ target: [staffAttendance.staffId, staffAttendance.date], set: { status, checkIn: time, markedBy: actor.id, updatedAt: sql`now()` } })
    .returning();
  return r;
}

export async function checkOut(db: Tx, actor: Actor, now = new Date()) {
  if (!actor.staffId) throw new AppError('Your login is not linked to a staff record.');
  const date = todayIST(now);
  const existing = await myStaffToday(db, actor, date);
  if (!existing?.checkIn) throw new AppError('Check in first');
  if (existing.checkOut) throw new AppError('You have already checked out today');
  const time = nowTimeIST(now);
  const [r] = await db.update(staffAttendance).set({ checkOut: time, updatedAt: sql`now()` }).where(eq(staffAttendance.id, existing.id)).returning();
  return r;
}

/** One staff member's records in a range, newest first. */
export async function staffHistory(db: Tx, staffId: number, from: string, to: string) {
  return db.select().from(staffAttendance)
    .where(and(eq(staffAttendance.staffId, staffId), gte(staffAttendance.date, from), lte(staffAttendance.date, to)))
    .orderBy(sql`${staffAttendance.date} desc`);
}

/** One student's records in a range, oldest first. */
export async function studentHistory(db: Tx, studentId: number, from: string, to: string) {
  return db.select().from(studentAttendance)
    .where(and(eq(studentAttendance.studentId, studentId), gte(studentAttendance.date, from), lte(studentAttendance.date, to)))
    .orderBy(asc(studentAttendance.date));
}

