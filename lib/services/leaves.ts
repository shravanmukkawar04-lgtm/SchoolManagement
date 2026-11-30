import { aliasedTable, and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { classes, leaveRequests, staff, staffAttendance, studentAttendance, students, users, type LeaveStatus } from '../db/schema';
import { AppError, forbidden, notFound } from '../errors';
import { leaveSchema, parse } from '../validation';
import { isManager, type Actor } from './access';
import { classesOfTeacher } from './academics';
import { calendarFor } from './calendar';
import { canSeeStudent } from './students';

export const LEAVE_TYPE_LABEL = { sick: 'Sick', casual: 'Casual', earned: 'Earned', family: 'Family', other: 'Other' } as const;

async function overlapping(db: Tx, who: { studentId?: number; staffId?: number }, from: string, to: string) {
  const [r] = await db.select({ id: leaveRequests.id }).from(leaveRequests).where(and(
    who.studentId ? eq(leaveRequests.studentId, who.studentId) : eq(leaveRequests.staffId, who.staffId!),
    inArray(leaveRequests.status, ['pending', 'approved']),
    sql`${leaveRequests.fromDate} <= ${to} and ${leaveRequests.toDate} >= ${from}`,
  ));
  if (r) throw new AppError('There is already a pending or approved leave for these dates', { fromDate: 'Overlaps another leave' });
}

/** A parent (for their child), the class teacher, or a manager applies for a student's leave. */
export async function applyStudentLeave(db: Tx, actor: Actor, studentId: number, input: unknown) {
  const v = parse(leaveSchema, input);
  const [s] = await db.select().from(students).where(eq(students.id, studentId));
  if (!s || !s.active) throw new AppError('Choose a student', { studentId: 'Choose a student' });
  if (!(await canSeeStudent(db, actor, s))) throw forbidden();
  await overlapping(db, { studentId }, v.fromDate, v.toDate);
  const [l] = await db.insert(leaveRequests).values({ ...v, studentId, appliedBy: actor.id }).returning();
  return l;
}

/** A staff member applies for their own leave. */
export async function applyStaffLeave(db: Tx, actor: Actor, input: unknown) {
  if (!actor.staffId) throw new AppError('Your login is not linked to a staff record. Ask the admin to link it.');
  const v = parse(leaveSchema, input);
  await overlapping(db, { staffId: actor.staffId }, v.fromDate, v.toDate);
  const [l] = await db.insert(leaveRequests).values({ ...v, staffId: actor.staffId, appliedBy: actor.id }).returning();
  return l;
}

/** Student leave: class teacher or manager. Staff leave: manager, never one's own. */
async function canReview(db: Tx, actor: Actor, l: typeof leaveRequests.$inferSelect) {
  if (l.staffId) return isManager(actor) && l.staffId !== actor.staffId;
  if (isManager(actor)) return true;
  if (actor.role !== 'teacher') return false;
  const [s] = await db.select({ classId: students.classId }).from(students).where(eq(students.id, l.studentId!));
  return (await classesOfTeacher(db, actor.staffId)).some((c) => c.id === s?.classId);
}

/**
 * Approves or rejects a pending leave. Approval marks every school day in the range as leave,
 * replacing whatever was recorded for those days.
 */
export async function reviewLeave(db: Tx, actor: Actor, id: number, decision: 'approved' | 'rejected', note?: string | null) {
  return db.transaction(async (tx) => {
    const [l] = await tx.select().from(leaveRequests).where(eq(leaveRequests.id, id)).for('update');
    if (!l) throw notFound('Leave request');
    if (!(await canReview(tx, actor, l))) throw forbidden();
    if (l.status !== 'pending') throw new AppError(`This leave is already ${l.status}`);
    const [u] = await tx.update(leaveRequests)
      .set({ status: decision, reviewedBy: actor.id, reviewNote: note?.trim() || null, reviewedAt: new Date() })
      .where(eq(leaveRequests.id, id)).returning();
    if (decision === 'approved') {
      const { workingDays } = await calendarFor(tx, l.fromDate, l.toDate);
      if (workingDays.length && l.studentId) {
        const [s] = await tx.select({ classId: students.classId }).from(students).where(eq(students.id, l.studentId));
        await tx.insert(studentAttendance)
          .values(workingDays.map((date) => ({ studentId: l.studentId!, classId: s?.classId ?? null, date, status: 'leave' as const, remark: 'Approved leave', markedBy: actor.id })))
          .onConflictDoUpdate({ target: [studentAttendance.studentId, studentAttendance.date], set: { status: 'leave', remark: 'Approved leave', markedBy: actor.id, updatedAt: sql`now()` } });
      }
      if (workingDays.length && l.staffId) {
        await tx.insert(staffAttendance)
          .values(workingDays.map((date) => ({ staffId: l.staffId!, date, status: 'on_leave' as const, remark: 'Approved leave', markedBy: actor.id })))
          .onConflictDoUpdate({ target: [staffAttendance.staffId, staffAttendance.date], set: { status: 'on_leave', checkIn: null, checkOut: null, remark: 'Approved leave', markedBy: actor.id, updatedAt: sql`now()` } });
      }
    }
    return u;
  });
}

/** The person who applied (or a manager) withdraws a pending request. */
export async function cancelLeave(db: Tx, actor: Actor, id: number) {
  const [l] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id));
  if (!l) throw notFound('Leave request');
  if (l.appliedBy !== actor.id && !isManager(actor)) throw forbidden();
  if (l.status !== 'pending') throw new AppError('Only a pending request can be cancelled');
  const [u] = await db.update(leaveRequests).set({ status: 'cancelled' }).where(eq(leaveRequests.id, id)).returning();
  return u;
}

export type LeaveFilter = { status?: LeaveStatus; kind?: 'student' | 'staff' };

/** Leave requests the actor may see, newest first, with whether the actor can review each. */
export async function listLeaves(db: Tx, actor: Actor, f: LeaveFilter = {}) {
  const reviewer = aliasedTable(users, 'reviewer');
  let scope;
  if (actor.role === 'parent') {
    scope = sql`${leaveRequests.studentId} in (select ${students.id} from ${students} where ${students.parentUserId} = ${actor.id})`;
  } else if (actor.role === 'teacher') {
    const own = (await classesOfTeacher(db, actor.staffId)).map((c) => c.id);
    scope = or(
      actor.staffId ? eq(leaveRequests.staffId, actor.staffId) : undefined,
      own.length ? inArray(students.classId, own) : undefined,
      eq(leaveRequests.appliedBy, actor.id),
    );
  }
  const rows = await db.select({
    leave: leaveRequests, studentName: students.name, studentClassId: students.classId, className: classes.name, section: classes.section,
    staffName: staff.name, appliedByName: users.name, reviewedByName: reviewer.name,
  }).from(leaveRequests)
    .leftJoin(students, eq(students.id, leaveRequests.studentId))
    .leftJoin(classes, eq(classes.id, students.classId))
    .leftJoin(staff, eq(staff.id, leaveRequests.staffId))
    .leftJoin(users, eq(users.id, leaveRequests.appliedBy))
    .leftJoin(reviewer, eq(reviewer.id, leaveRequests.reviewedBy))
    .where(and(
      scope,
      f.status ? eq(leaveRequests.status, f.status) : undefined,
      f.kind === 'student' ? sql`${leaveRequests.studentId} is not null` : f.kind === 'staff' ? sql`${leaveRequests.staffId} is not null` : undefined,
    ))
    .orderBy(desc(leaveRequests.createdAt), desc(leaveRequests.id));
  const own = actor.role === 'teacher' ? new Set((await classesOfTeacher(db, actor.staffId)).map((c) => c.id)) : new Set<number>();
  return rows.map((r) => {
    const l = r.leave;
    const canDecide = l.status === 'pending' && (l.staffId
      ? isManager(actor) && l.staffId !== actor.staffId
      : isManager(actor) || (actor.role === 'teacher' && r.studentClassId !== null && own.has(r.studentClassId)));
    const canCancel = l.status === 'pending' && (l.appliedBy === actor.id || isManager(actor));
    return { ...r, canDecide, canCancel };
  });
}

export async function pendingLeaveCount(db: Tx, actor: Actor) {
  return (await listLeaves(db, actor, { status: 'pending' })).filter((l) => l.canDecide).length;
}
