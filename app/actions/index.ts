'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getDb, type DB } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { formToObject } from '@/lib/validation';
import { actorOf, endSession, requireUser, startSession } from '@/lib/auth/current';
import type { Actor } from '@/lib/services/access';
import { authenticate, countUsers, createFirstAdmin, createUser, resetPassword, setUserActive, updateUser } from '@/lib/services/users';
import { updateSettings } from '@/lib/services/settings';
import { createDepartment, createStaff, deleteDepartment, setStaffActive, updateDepartment, updateStaff } from '@/lib/services/staff';
import {
  allocateSubject, clearTimetableSlot, createClass, createPeriod, createSubject, deleteClass, deletePeriod, deleteSubject,
  removeAllocation, setTimetableSlot, updateClass, updatePeriod, updateSubject,
} from '@/lib/services/academics';
import { createStudent, setStudentActive, updateStudent } from '@/lib/services/students';
import { checkIn, checkOut, markClassAttendance, markStaffAttendance } from '@/lib/services/attendance';
import { applyStaffLeave, applyStudentLeave, cancelLeave, reviewLeave } from '@/lib/services/leaves';
import { createHoliday, deleteHoliday, updateHoliday } from '@/lib/services/calendar';
import type { ActionState } from './state';

/** Turns a thrown AppError into form state. Anything else is a real bug and is logged. */
function fail(e: unknown): ActionState {
  if (e instanceof AppError) return { error: e.message, fieldErrors: e.fieldErrors };
  console.error(e);
  return { error: 'Something went wrong. Please try again.' };
}

const idOf = (fd: FormData, key = 'id') => {
  const n = Number(fd.get(key));
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Runs a signed-in action, turns errors into form state and refreshes the given pages. */
async function run(paths: string[], fn: (db: DB, actor: Actor) => Promise<unknown>, message?: string): Promise<ActionState> {
  const user = await requireUser();
  try {
    await fn(await getDb(), actorOf(user));
  } catch (e) {
    return fail(e);
  }
  for (const p of paths) revalidatePath(p, p === '/' ? 'layout' : 'page');
  return { ok: true, message };
}

const need = (id: number | null, what: string) => {
  if (!id) throw new AppError(`${what} not found`);
  return id;
};

/* ---------- Auth ---------- */

const attempts = new Map<string, { n: number; until: number }>();

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const password = String(fd.get('password') ?? '');
  if (!email || !password) return { error: 'Enter your email and password' };
  const a = attempts.get(email);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: 'Too many attempts. Wait a few minutes and try again.' };
  const u = await authenticate(await getDb(), email, password);
  if (!u) {
    const n = (a && a.until > Date.now() ? a.n : 0) + 1;
    attempts.set(email, { n, until: Date.now() + 5 * 60_000 });
    return { error: 'Wrong email or password, or the account is deactivated' };
  }
  attempts.delete(email);
  await startSession(u);
  redirect('/');
}

export async function logoutAction() {
  await endSession();
  redirect('/login');
}

export async function hasUsers() {
  return (await countUsers(await getDb())) > 0;
}

export async function setupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await createFirstAdmin(await getDb(), formToObject(fd));
    await startSession(u);
  } catch (e) {
    return fail(e);
  }
  redirect('/');
}

export async function changeOwnPasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const password = String(fd.get('password') ?? '');
  if (password !== String(fd.get('confirm') ?? '')) return { error: 'The passwords do not match', fieldErrors: { confirm: 'Does not match' } };
  try {
    const u = await resetPassword(await getDb(), actorOf(user), user.id, { password });
    await startSession(u);
  } catch (e) {
    return fail(e);
  }
  return { ok: true, message: 'Password changed' };
}

/* ---------- Users & settings ---------- */

export async function saveUserAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  const staffId = idOf(fd, 'staffId');
  return run(['/users', '/staff'], (db, a) => (id ? updateUser(db, a, id, formToObject(fd), staffId) : createUser(db, a, formToObject(fd), staffId)));
}

export async function setUserActiveAction(_: ActionState, fd: FormData) {
  return run(['/users'], (db, a) => setUserActive(db, a, need(idOf(fd), 'User'), fd.get('active') === 'true'));
}

export async function resetUserPasswordAction(_: ActionState, fd: FormData) {
  return run(['/users'], (db, a) => resetPassword(db, a, need(idOf(fd), 'User'), formToObject(fd)), 'Password reset. The user has been signed out.');
}

export async function saveSettingsAction(_: ActionState, fd: FormData) {
  return run(['/'], (db, a) => updateSettings(db, a, { ...formToObject(fd), workingDays: fd.getAll('workingDays').map(String) }), 'Settings saved');
}

/* ---------- Staff ---------- */

export async function saveDepartmentAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  return run(['/staff/departments', '/staff'], (db, a) => (id ? updateDepartment(db, a, id, formToObject(fd)) : createDepartment(db, a, formToObject(fd))));
}

export async function deleteDepartmentAction(_: ActionState, fd: FormData) {
  return run(['/staff/departments'], (db, a) => deleteDepartment(db, a, need(idOf(fd), 'Department')));
}

export async function saveStaffAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  return run(['/staff', '/staff/[id]'], (db, a) => (id ? updateStaff(db, a, id, formToObject(fd)) : createStaff(db, a, formToObject(fd))));
}

export async function setStaffActiveAction(_: ActionState, fd: FormData) {
  return run(['/staff', '/staff/[id]'], (db, a) => setStaffActive(db, a, need(idOf(fd), 'Staff member'), fd.get('active') === 'true'));
}

/* ---------- Classes, subjects, timetable ---------- */

export async function saveClassAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  return run(['/classes', '/classes/[id]'], (db, a) => (id ? updateClass(db, a, id, formToObject(fd)) : createClass(db, a, formToObject(fd))));
}

export async function deleteClassAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const r = await run(['/classes'], (db, a) => deleteClass(db, a, need(idOf(fd), 'Class')));
  if (r?.ok) redirect('/classes');
  return r;
}

export async function saveSubjectAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  return run(['/subjects'], (db, a) => (id ? updateSubject(db, a, id, formToObject(fd)) : createSubject(db, a, formToObject(fd))));
}

export async function deleteSubjectAction(_: ActionState, fd: FormData) {
  return run(['/subjects'], (db, a) => deleteSubject(db, a, need(idOf(fd), 'Subject')));
}

export async function allocateSubjectAction(_: ActionState, fd: FormData) {
  return run(['/classes/[id]'], (db, a) => allocateSubject(db, a, formToObject(fd)));
}

export async function removeAllocationAction(_: ActionState, fd: FormData) {
  return run(['/classes/[id]'], (db, a) => removeAllocation(db, a, need(idOf(fd), 'Allocation')));
}

export async function savePeriodAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  return run(['/timetable'], (db, a) => (id ? updatePeriod(db, a, id, formToObject(fd)) : createPeriod(db, a, formToObject(fd))));
}

export async function deletePeriodAction(_: ActionState, fd: FormData) {
  return run(['/timetable'], (db, a) => deletePeriod(db, a, need(idOf(fd), 'Period')));
}

export async function saveSlotAction(_: ActionState, fd: FormData) {
  return run(['/timetable', '/classes/[id]'], (db, a) => setTimetableSlot(db, a, formToObject(fd)));
}

export async function clearSlotAction(_: ActionState, fd: FormData) {
  return run(['/timetable', '/classes/[id]'], (db, a) => clearTimetableSlot(db, a, need(idOf(fd, 'classId'), 'Class'), Number(fd.get('day')), need(idOf(fd, 'periodId'), 'Period')));
}

/* ---------- Students ---------- */

export async function saveStudentAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  return run(['/students', '/students/[id]', '/classes/[id]'], (db, a) => (id ? updateStudent(db, a, id, formToObject(fd)) : createStudent(db, a, formToObject(fd))));
}

export async function setStudentActiveAction(_: ActionState, fd: FormData) {
  return run(['/students', '/students/[id]'], (db, a) => setStudentActive(db, a, need(idOf(fd), 'Student'), fd.get('active') === 'true'));
}

/* ---------- Attendance ---------- */

function entriesOf(fd: FormData) {
  try {
    return JSON.parse(String(fd.get('entries') ?? '[]'));
  } catch {
    return [];
  }
}

export async function markClassAttendanceAction(_: ActionState, fd: FormData) {
  return run(['/attendance', '/'], (db, a) => markClassAttendance(db, a, need(idOf(fd, 'classId'), 'Class'), String(fd.get('date')), entriesOf(fd)), 'Attendance saved');
}

export async function markStaffAttendanceAction(_: ActionState, fd: FormData) {
  return run(['/staff-attendance', '/'], (db, a) => markStaffAttendance(db, a, String(fd.get('date')), entriesOf(fd)), 'Staff attendance saved');
}

export async function checkInAction(_: ActionState, fd: FormData) {
  return run(['/', '/staff-attendance'], (db, a) => (fd.get('kind') === 'out' ? checkOut(db, a) : checkIn(db, a)));
}

/* ---------- Leave ---------- */

export async function applyLeaveAction(_: ActionState, fd: FormData) {
  const studentId = idOf(fd, 'studentId');
  return run(['/leaves', '/'], (db, a) => {
    if (fd.get('for') === 'student') {
      if (!studentId) throw new AppError('Choose a student', { studentId: 'Choose a student' });
      return applyStudentLeave(db, a, studentId, formToObject(fd));
    }
    return applyStaffLeave(db, a, formToObject(fd));
  }, 'Leave request submitted');
}

export async function reviewLeaveAction(_: ActionState, fd: FormData) {
  const decision = fd.get('decision') === 'approved' ? 'approved' : 'rejected';
  return run(['/leaves', '/'], (db, a) => reviewLeave(db, a, need(idOf(fd), 'Leave'), decision, String(fd.get('note') ?? '')));
}

export async function cancelLeaveAction(_: ActionState, fd: FormData) {
  return run(['/leaves', '/'], (db, a) => cancelLeave(db, a, need(idOf(fd), 'Leave')));
}

/* ---------- Holidays ---------- */

export async function saveHolidayAction(_: ActionState, fd: FormData) {
  const id = idOf(fd);
  return run(['/holidays', '/'], (db, a) => (id ? updateHoliday(db, a, id, formToObject(fd)) : createHoliday(db, a, formToObject(fd))));
}

export async function deleteHolidayAction(_: ActionState, fd: FormData) {
  return run(['/holidays', '/'], (db, a) => deleteHoliday(db, a, need(idOf(fd), 'Holiday')));
}
