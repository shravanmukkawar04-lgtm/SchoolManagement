import { and, asc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { classes, students, users } from '../db/schema';
import { AppError, forbidden, notFound } from '../errors';
import { parse, studentSchema } from '../validation';
import { isManager, requireManager, type Actor } from './access';
import { classesOfTeacher } from './academics';

export type Student = typeof students.$inferSelect;

async function checkParent(db: Tx, parentUserId: number | null) {
  if (!parentUserId) return;
  const [u] = await db.select().from(users).where(eq(users.id, parentUserId));
  if (!u || u.role !== 'parent') throw new AppError('Choose a parent login', { parentUserId: 'Not a parent login' });
}

const dup = (e: unknown): never => {
  if (String((e as { cause?: { message?: string } })?.cause?.message ?? e).includes('students_admission_uq')) {
    throw new AppError('This admission number is already used', { admissionNo: 'Already used' });
  }
  throw e;
};

export async function createStudent(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(studentSchema, input);
  await checkParent(db, v.parentUserId);
  const [s] = await db.insert(students).values(v).returning().catch(dup);
  return s;
}

export async function updateStudent(db: Tx, actor: Actor, id: number, input: unknown) {
  requireManager(actor);
  const v = parse(studentSchema, input);
  await checkParent(db, v.parentUserId);
  const [s] = await db.update(students).set(v).where(eq(students.id, id)).returning().catch(dup);
  if (!s) throw notFound('Student');
  return s;
}

export async function setStudentActive(db: Tx, actor: Actor, id: number, active: boolean) {
  requireManager(actor);
  const [s] = await db.update(students).set({ active }).where(eq(students.id, id)).returning();
  if (!s) throw notFound('Student');
  return s;
}

export type StudentFilter = { q?: string; classId?: number; includeInactive?: boolean };

/**
 * Students the actor may see: managers see everyone, a class teacher their classes, a parent their children.
 */
export async function listStudents(db: Tx, actor: Actor, f: StudentFilter = {}) {
  const q = f.q?.trim();
  let scope;
  if (actor.role === 'parent') scope = eq(students.parentUserId, actor.id);
  else if (actor.role === 'teacher') {
    const own = (await classesOfTeacher(db, actor.staffId)).map((c) => c.id);
    scope = own.length ? inArray(students.classId, own) : sql`false`;
  }
  return db.select({ student: students, className: classes.name, section: classes.section, parentName: users.name })
    .from(students).leftJoin(classes, eq(classes.id, students.classId)).leftJoin(users, eq(users.id, students.parentUserId))
    .where(and(
      scope,
      f.includeInactive ? undefined : eq(students.active, true),
      f.classId ? eq(students.classId, f.classId) : undefined,
      q ? or(ilike(students.name, `%${q}%`), ilike(students.admissionNo, `%${q}%`), ilike(students.guardianName, `%${q}%`), ilike(students.guardianPhone, `%${q}%`)) : undefined,
    ))
    .orderBy(asc(classes.name), asc(classes.section), sql`${students.rollNo} nulls last`, asc(students.name));
}

/** Can this actor see this student's records? */
export async function canSeeStudent(db: Tx, actor: Actor, s: Student) {
  if (isManager(actor)) return true;
  if (actor.role === 'parent') return s.parentUserId === actor.id;
  if (actor.role === 'teacher') return (await classesOfTeacher(db, actor.staffId)).some((c) => c.id === s.classId);
  return false;
}

export async function getStudent(db: Tx, actor: Actor, id: number) {
  const [r] = await db.select({ student: students, className: classes.name, section: classes.section, parentName: users.name, parentEmail: users.email })
    .from(students).leftJoin(classes, eq(classes.id, students.classId)).leftJoin(users, eq(users.id, students.parentUserId))
    .where(eq(students.id, id));
  if (!r) throw notFound('Student');
  if (!(await canSeeStudent(db, actor, r.student))) throw forbidden();
  return r;
}

/** Active students of a class in roll order, for the attendance register. */
export async function classRoster(db: Tx, classId: number) {
  return db.select().from(students).where(and(eq(students.classId, classId), eq(students.active, true)))
    .orderBy(sql`${students.rollNo} nulls last`, asc(students.name));
}
