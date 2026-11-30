import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { sql } from 'drizzle-orm';
import * as schema from '@/lib/db/schema';
import type { DB } from '@/lib/db';
import type { Actor } from '@/lib/services/access';
import { createFirstAdmin, createUser } from '@/lib/services/users';
import { createStaff } from '@/lib/services/staff';
import { createClass, createSubject } from '@/lib/services/academics';
import { createStudent } from '@/lib/services/students';
import { updateSettings } from '@/lib/services/settings';

/** A fresh, empty Postgres (PGlite, in memory) with all migrations applied. */
export async function makeDb(): Promise<DB> {
  const db = drizzle(new PGlite(), { schema }) as unknown as DB;
  await migrate(db as never, { migrationsFolder: `${process.cwd()}/drizzle` });
  return db;
}

export async function reset(db: DB) {
  await db.execute(sql`TRUNCATE users, settings, departments, staff, classes, subjects, class_subjects, periods, timetable_entries, students, student_attendance, staff_attendance, leave_requests, holidays RESTART IDENTITY CASCADE`);
}

/**
 * Admin, principal, a class teacher (Grade 5 A) and another teacher, a parent with two children in Grade 5 A,
 * and one student in Grade 6 A. School days are Monday–Friday.
 */
export async function seed(db: DB) {
  const adminUser = await createFirstAdmin(db, { name: 'Admin', email: 'admin@school.test', password: 'admin-pass-1' });
  const admin: Actor = { id: adminUser.id, role: 'admin', staffId: null };
  await updateSettings(db, admin, { schoolName: 'Test School', workingDays: ['1', '2', '3', '4', '5'], minAttendancePct: '75', staffLateAfter: '09:15' });

  const sPrincipal = await createStaff(db, admin, { empCode: 'E001', name: 'Meera Principal', designation: 'Principal', staffType: 'teaching' });
  const sTeacher = await createStaff(db, admin, { empCode: 'E002', name: 'Ravi Teacher', designation: 'Teacher', staffType: 'teaching' });
  const sOther = await createStaff(db, admin, { empCode: 'E003', name: 'Asha Other', designation: 'Teacher', staffType: 'teaching' });

  const uPrincipal = await createUser(db, admin, { name: 'Meera', email: 'principal@school.test', password: 'pass-pass-1', role: 'principal' }, sPrincipal.id);
  const uTeacher = await createUser(db, admin, { name: 'Ravi', email: 'ravi@school.test', password: 'pass-pass-1', role: 'teacher' }, sTeacher.id);
  const uOther = await createUser(db, admin, { name: 'Asha', email: 'asha@school.test', password: 'pass-pass-1', role: 'teacher' }, sOther.id);
  const uParent = await createUser(db, admin, { name: 'Parent', email: 'parent@school.test', password: 'pass-pass-1', role: 'parent' });

  const principal: Actor = { id: uPrincipal.id, role: 'principal', staffId: sPrincipal.id };
  const teacher: Actor = { id: uTeacher.id, role: 'teacher', staffId: sTeacher.id };
  const other: Actor = { id: uOther.id, role: 'teacher', staffId: sOther.id };
  const parent: Actor = { id: uParent.id, role: 'parent', staffId: null };

  const c5 = await createClass(db, admin, { name: 'Grade 5', section: 'a', classTeacherId: String(sTeacher.id) });
  const c6 = await createClass(db, admin, { name: 'Grade 6', section: 'A', classTeacherId: String(sOther.id) });
  const math = await createSubject(db, admin, { name: 'Mathematics', code: 'math' });

  const s1 = await createStudent(db, admin, { admissionNo: 'A1', rollNo: '1', name: 'Aarav', classId: String(c5.id), parentUserId: String(uParent.id) });
  const s2 = await createStudent(db, admin, { admissionNo: 'A2', rollNo: '2', name: 'Diya', classId: String(c5.id), parentUserId: String(uParent.id) });
  const s3 = await createStudent(db, admin, { admissionNo: 'A3', rollNo: '1', name: 'Kabir', classId: String(c6.id) });

  return { admin, principal, teacher, other, parent, sPrincipal, sTeacher, sOther, c5, c6, math, s1, s2, s3 };
}

// 2026-11-23 is a Monday.
export const MON = '2026-11-23';
export const TUE = '2026-11-24';
export const WED = '2026-11-25';
export const SAT = '2026-11-28';
