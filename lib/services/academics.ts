import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { classes, classSubjects, periods, staff, students, subjects, timetableEntries } from '../db/schema';
import { AppError, notFound } from '../errors';
import { classSchema, classSubjectSchema, parse, periodSchema, subjectSchema, timetableSchema } from '../validation';
import { requireManager, type Actor } from './access';

export type ClassRow = typeof classes.$inferSelect;

export const className = (c: { name: string; section: string }) => (c.section ? `${c.name} – ${c.section}` : c.name);

const pgMsg = (e: unknown) => String((e as { cause?: { message?: string } })?.cause?.message ?? (e as Error)?.message ?? e);

/* ---------- Classes ---------- */

async function checkTeacher(db: Tx, teacherId: number | null) {
  if (!teacherId) return;
  const [t] = await db.select().from(staff).where(eq(staff.id, teacherId));
  if (!t || !t.active) throw new AppError('Choose an active staff member', { classTeacherId: 'Not an active staff member' });
}

const dupClass = (e: unknown): never => {
  if (pgMsg(e).includes('classes_name_section_uq')) throw new AppError('This class and section already exist', { section: 'Already exists' });
  throw e;
};

export async function createClass(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(classSchema, input);
  await checkTeacher(db, v.classTeacherId);
  const [c] = await db.insert(classes).values(v).returning().catch(dupClass);
  return c;
}

export async function updateClass(db: Tx, actor: Actor, id: number, input: unknown) {
  requireManager(actor);
  const v = parse(classSchema, input);
  await checkTeacher(db, v.classTeacherId);
  const [c] = await db.update(classes).set(v).where(eq(classes.id, id)).returning().catch(dupClass);
  if (!c) throw notFound('Class');
  return c;
}

export async function deleteClass(db: Tx, actor: Actor, id: number) {
  requireManager(actor);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(students).where(and(eq(students.classId, id), eq(students.active, true)));
  if (Number(n) > 0) throw new AppError('Move the students to another class before deleting this one');
  await db.delete(classes).where(eq(classes.id, id));
}

export async function listClasses(db: Tx) {
  return db.select({
    id: classes.id, name: classes.name, section: classes.section, room: classes.room, classTeacherId: classes.classTeacherId,
    classTeacherName: staff.name,
    studentCount: sql<number>`(select count(*)::int from ${students} where ${students.classId} = ${classes.id} and ${students.active})`,
    subjectCount: sql<number>`(select count(*)::int from ${classSubjects} where ${classSubjects.classId} = ${classes.id})`,
  }).from(classes).leftJoin(staff, eq(staff.id, classes.classTeacherId))
    .orderBy(sql`length(${classes.name})`, asc(classes.name), asc(classes.section));
}

export async function getClass(db: Tx, id: number) {
  const [r] = await db.select({ c: classes, classTeacherName: staff.name }).from(classes)
    .leftJoin(staff, eq(staff.id, classes.classTeacherId)).where(eq(classes.id, id));
  if (!r) throw notFound('Class');
  return { ...r.c, classTeacherName: r.classTeacherName };
}

/** Classes this staff member is the class teacher of. */
export async function classesOfTeacher(db: Tx, staffId: number | null) {
  if (!staffId) return [];
  return db.select().from(classes).where(eq(classes.classTeacherId, staffId)).orderBy(asc(classes.name), asc(classes.section));
}

/* ---------- Subjects ---------- */

export async function listSubjects(db: Tx) {
  return db.select({
    id: subjects.id, name: subjects.name, code: subjects.code,
    classCount: sql<number>`(select count(*)::int from class_subjects cs where cs.subject_id = "subjects"."id")`,
  }).from(subjects).orderBy(asc(subjects.name));
}

const dupSubject = (e: unknown): never => {
  if (pgMsg(e).includes('subjects_code_uq')) throw new AppError('This subject code is already used', { code: 'Already used' });
  throw e;
};

export async function createSubject(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(subjectSchema, input);
  const [s] = await db.insert(subjects).values(v).returning().catch(dupSubject);
  return s;
}

export async function updateSubject(db: Tx, actor: Actor, id: number, input: unknown) {
  requireManager(actor);
  const v = parse(subjectSchema, input);
  const [s] = await db.update(subjects).set(v).where(eq(subjects.id, id)).returning().catch(dupSubject);
  if (!s) throw notFound('Subject');
  return s;
}

export async function deleteSubject(db: Tx, actor: Actor, id: number) {
  requireManager(actor);
  await db.delete(subjects).where(eq(subjects.id, id));
}

/* ---------- Subject allocation ---------- */

/** Adds a subject to a class (or changes who teaches it). */
export async function allocateSubject(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(classSubjectSchema, input);
  const [r] = await db.insert(classSubjects).values(v)
    .onConflictDoUpdate({ target: [classSubjects.classId, classSubjects.subjectId], set: { teacherId: v.teacherId } }).returning();
  return r;
}

export async function removeAllocation(db: Tx, actor: Actor, id: number) {
  requireManager(actor);
  await db.delete(classSubjects).where(eq(classSubjects.id, id));
}

export async function classAllocations(db: Tx, classId: number) {
  return db.select({ id: classSubjects.id, subjectId: subjects.id, subjectName: subjects.name, subjectCode: subjects.code, teacherId: staff.id, teacherName: staff.name })
    .from(classSubjects).innerJoin(subjects, eq(subjects.id, classSubjects.subjectId)).leftJoin(staff, eq(staff.id, classSubjects.teacherId))
    .where(eq(classSubjects.classId, classId)).orderBy(asc(subjects.name));
}

/* ---------- Periods (bell schedule) ---------- */

export async function listPeriods(db: Tx) {
  return db.select().from(periods).orderBy(asc(periods.startTime));
}

async function checkOverlap(db: Tx, start: string, end: string, exceptId?: number) {
  const all = await listPeriods(db);
  const clash = all.find((p) => p.id !== exceptId && p.startTime.slice(0, 5) < end && start < p.endTime.slice(0, 5));
  if (clash) throw new AppError(`Overlaps with ${clash.label}`, { startTime: `Overlaps with ${clash.label}` });
}

export async function createPeriod(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(periodSchema, input);
  await checkOverlap(db, v.startTime, v.endTime);
  const [p] = await db.insert(periods).values(v).returning();
  return p;
}

export async function updatePeriod(db: Tx, actor: Actor, id: number, input: unknown) {
  requireManager(actor);
  const v = parse(periodSchema, input);
  await checkOverlap(db, v.startTime, v.endTime, id);
  const [p] = await db.update(periods).set(v).where(eq(periods.id, id)).returning();
  if (!p) throw notFound('Period');
  return p;
}

export async function deletePeriod(db: Tx, actor: Actor, id: number) {
  requireManager(actor);
  await db.delete(periods).where(eq(periods.id, id));
}

/* ---------- Timetable ---------- */

/** Puts a subject (and teacher) into one slot of a class's week. Replaces whatever was there. */
export async function setTimetableSlot(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(timetableSchema, input);
  const [p] = await db.select().from(periods).where(eq(periods.id, v.periodId));
  if (!p) throw notFound('Period');
  if (p.isBreak) throw new AppError('Nothing can be scheduled in a break');
  if (v.teacherId) {
    const [clash] = await db.select({ classId: timetableEntries.classId, name: classes.name, section: classes.section })
      .from(timetableEntries).innerJoin(classes, eq(classes.id, timetableEntries.classId))
      .where(and(eq(timetableEntries.teacherId, v.teacherId), eq(timetableEntries.day, v.day), eq(timetableEntries.periodId, v.periodId)));
    if (clash && clash.classId !== v.classId) {
      throw new AppError(`This teacher already has ${className(clash)} in this period`, { teacherId: `Busy with ${className(clash)}` });
    }
  }
  const [r] = await db.insert(timetableEntries).values(v)
    .onConflictDoUpdate({ target: [timetableEntries.classId, timetableEntries.day, timetableEntries.periodId], set: { subjectId: v.subjectId, teacherId: v.teacherId } })
    .returning();
  return r;
}

export async function clearTimetableSlot(db: Tx, actor: Actor, classId: number, day: number, periodId: number) {
  requireManager(actor);
  await db.delete(timetableEntries).where(and(eq(timetableEntries.classId, classId), eq(timetableEntries.day, day), eq(timetableEntries.periodId, periodId)));
}

const ttSelect = {
  id: timetableEntries.id, classId: timetableEntries.classId, day: timetableEntries.day, periodId: timetableEntries.periodId,
  subjectId: subjects.id, subjectName: subjects.name, subjectCode: subjects.code, teacherId: staff.id, teacherName: staff.name,
  className: classes.name, section: classes.section,
};

export async function classTimetable(db: Tx, classId: number) {
  return db.select(ttSelect).from(timetableEntries)
    .innerJoin(subjects, eq(subjects.id, timetableEntries.subjectId))
    .innerJoin(classes, eq(classes.id, timetableEntries.classId))
    .leftJoin(staff, eq(staff.id, timetableEntries.teacherId))
    .where(eq(timetableEntries.classId, classId));
}

export async function teacherTimetable(db: Tx, staffId: number) {
  return db.select(ttSelect).from(timetableEntries)
    .innerJoin(subjects, eq(subjects.id, timetableEntries.subjectId))
    .innerJoin(classes, eq(classes.id, timetableEntries.classId))
    .leftJoin(staff, eq(staff.id, timetableEntries.teacherId))
    .where(eq(timetableEntries.teacherId, staffId));
}
