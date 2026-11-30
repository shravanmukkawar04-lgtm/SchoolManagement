import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { classes, departments, staff, users } from '../db/schema';
import { AppError, notFound } from '../errors';
import { departmentSchema, parse, staffSchema } from '../validation';
import { requireManager, type Actor } from './access';

export type Staff = typeof staff.$inferSelect;

/* ---------- Departments ---------- */

export async function listDepartments(db: Tx) {
  return db.select({
    id: departments.id, name: departments.name, description: departments.description,
    staffCount: sql<number>`(select count(*)::int from staff s where s.department_id = "departments"."id" and s.active)`,
  }).from(departments).orderBy(asc(departments.name));
}

const dupDept = (e: unknown) => {
  if (String((e as { cause?: { message?: string } })?.cause?.message ?? e).includes('departments_name_uq')) {
    throw new AppError('A department with this name already exists', { name: 'Already exists' });
  }
  throw e;
};

export async function createDepartment(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(departmentSchema, input);
  const [d] = await db.insert(departments).values(v).returning().catch(dupDept);
  return d;
}

export async function updateDepartment(db: Tx, actor: Actor, id: number, input: unknown) {
  requireManager(actor);
  const v = parse(departmentSchema, input);
  const [d] = await db.update(departments).set(v).where(eq(departments.id, id)).returning().catch(dupDept);
  if (!d) throw notFound('Department');
  return d;
}

export async function deleteDepartment(db: Tx, actor: Actor, id: number) {
  requireManager(actor);
  await db.delete(departments).where(eq(departments.id, id));
}

/* ---------- Staff ---------- */

const dupStaff = (e: unknown) => {
  if (String((e as { cause?: { message?: string } })?.cause?.message ?? e).includes('staff_emp_code_uq')) {
    throw new AppError('This employee code is already used', { empCode: 'Already used' });
  }
  throw e;
};

export async function createStaff(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(staffSchema, input);
  const [s] = await db.insert(staff).values(v).returning().catch(dupStaff);
  return s;
}

export async function updateStaff(db: Tx, actor: Actor, id: number, input: unknown) {
  requireManager(actor);
  const v = parse(staffSchema, input);
  const [s] = await db.update(staff).set(v).where(eq(staff.id, id)).returning().catch(dupStaff);
  if (!s) throw notFound('Staff member');
  return s;
}

export async function setStaffActive(db: Tx, actor: Actor, id: number, active: boolean) {
  requireManager(actor);
  const [s] = await db.update(staff).set({ active }).where(eq(staff.id, id)).returning();
  if (!s) throw notFound('Staff member');
  return s;
}

export type StaffFilter = { q?: string; departmentId?: number; type?: 'teaching' | 'non_teaching'; includeInactive?: boolean };

export async function listStaff(db: Tx, f: StaffFilter = {}) {
  const q = f.q?.trim();
  return db.select({
    staff, departmentName: departments.name, userEmail: users.email,
    classTeacherOf: sql<string | null>`(select string_agg(${classes.name} || case when ${classes.section} <> '' then ' ' || ${classes.section} else '' end, ', ') from ${classes} where ${classes.classTeacherId} = ${staff.id})`,
  }).from(staff)
    .leftJoin(departments, eq(departments.id, staff.departmentId))
    .leftJoin(users, eq(users.id, staff.userId))
    .where(and(
      f.includeInactive ? undefined : eq(staff.active, true),
      f.departmentId ? eq(staff.departmentId, f.departmentId) : undefined,
      f.type ? eq(staff.staffType, f.type) : undefined,
      q ? or(ilike(staff.name, `%${q}%`), ilike(staff.empCode, `%${q}%`), ilike(staff.designation, `%${q}%`), ilike(staff.phone, `%${q}%`)) : undefined,
    ))
    .orderBy(asc(staff.name));
}

export async function getStaff(db: Tx, id: number) {
  const [r] = await db.select({ staff, departmentName: departments.name, userEmail: users.email, userRole: users.role })
    .from(staff).leftJoin(departments, eq(departments.id, staff.departmentId)).leftJoin(users, eq(users.id, staff.userId))
    .where(eq(staff.id, id));
  if (!r) throw notFound('Staff member');
  return r;
}

/** Active teaching staff, for pickers. */
export async function teacherOptions(db: Tx) {
  return db.select({ id: staff.id, name: staff.name, empCode: staff.empCode }).from(staff)
    .where(and(eq(staff.active, true), eq(staff.staffType, 'teaching'))).orderBy(asc(staff.name));
}

/** Staff that have no login yet (plus the one already linked to `userId`), for the user form. */
export async function linkableStaff(db: Tx) {
  return db.select({ id: staff.id, name: staff.name, empCode: staff.empCode, userId: staff.userId }).from(staff)
    .where(eq(staff.active, true)).orderBy(asc(staff.name));
}
