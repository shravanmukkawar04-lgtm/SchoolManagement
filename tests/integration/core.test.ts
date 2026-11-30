import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DB } from '@/lib/db';
import { makeDb, reset, seed } from '../helpers';
import { authenticate, createUser, listUsers, resetPassword, setUserActive, updateUser } from '@/lib/services/users';
import { createDepartment, createStaff, listDepartments, listStaff, updateStaff } from '@/lib/services/staff';
import {
  allocateSubject, classAllocations, classTimetable, createClass, createPeriod, createSubject, deleteClass, listClasses,
  setTimetableSlot, teacherTimetable,
} from '@/lib/services/academics';
import { getStudent, listStudents, createStudent } from '@/lib/services/students';
import { getSettings, updateSettings } from '@/lib/services/settings';

let db: DB;
beforeAll(async () => { db = await makeDb(); });
beforeEach(async () => { await reset(db); });

describe('users and roles', () => {
  it('signs in with linked staff, and only the admin manages logins', async () => {
    const { teacher, sTeacher, principal } = await seed(db);
    const u = await authenticate(db, 'RAVI@school.test', 'pass-pass-1');
    expect(u).toMatchObject({ role: 'teacher', staffId: sTeacher.id });
    expect(await authenticate(db, 'ravi@school.test', 'wrong')).toBeNull();
    await expect(createUser(db, principal, { name: 'X', email: 'x@x.test', password: 'pass-pass-1', role: 'teacher' })).rejects.toThrow(/permission/);
    await expect(createUser(db, teacher, { name: 'X', email: 'x@x.test', password: 'pass-pass-1', role: 'teacher' })).rejects.toThrow(/permission/);
  });

  it('refuses duplicate emails, a second login for one staff member, and parents as staff', async () => {
    const { admin, sTeacher, sOther } = await seed(db);
    await expect(createUser(db, admin, { name: 'X', email: 'Ravi@School.test', password: 'pass-pass-1', role: 'teacher' })).rejects.toThrow(/already used/);
    await expect(createUser(db, admin, { name: 'X', email: 'x@x.test', password: 'pass-pass-1', role: 'teacher' }, sTeacher.id)).rejects.toThrow(/already has a login/);
    await expect(createUser(db, admin, { name: 'X', email: 'y@x.test', password: 'pass-pass-1', role: 'parent' }, sOther.id)).rejects.toThrow(/cannot be linked/);
  });

  it('deactivating or resetting a password signs the user out', async () => {
    const { admin, teacher } = await seed(db);
    const before = (await listUsers(db)).find((u) => u.id === teacher.id)!;
    await resetPassword(db, admin, teacher.id, { password: 'new-pass-123' });
    await setUserActive(db, admin, teacher.id, false);
    const after = (await listUsers(db)).find((u) => u.id === teacher.id)!;
    expect(after.sessionVersion).toBeGreaterThan(before.sessionVersion);
    expect(await authenticate(db, 'ravi@school.test', 'new-pass-123')).toBeNull();
    await expect(setUserActive(db, admin, admin.id, false)).rejects.toThrow(/own account/);
    await expect(updateUser(db, admin, admin.id, { name: 'A', email: 'admin@school.test', role: 'teacher' })).rejects.toThrow(/own admin role/);
  });
});

describe('staff and departments', () => {
  it('registers staff into departments and searches them', async () => {
    const { admin, principal, teacher } = await seed(db);
    const sci = await createDepartment(db, principal, { name: 'Science' });
    await expect(createDepartment(db, admin, { name: 'science' })).rejects.toThrow(/already exists/);
    await expect(createDepartment(db, teacher, { name: 'Arts' })).rejects.toThrow(/permission/);
    const s = await createStaff(db, admin, { empCode: 'E010', name: 'Neha', designation: 'Lab assistant', staffType: 'non_teaching', departmentId: String(sci.id), phone: '98765 43210' });
    expect(s.phone).toBe('9876543210');
    await expect(createStaff(db, admin, { empCode: 'e010', name: 'Dup', designation: 'X', staffType: 'teaching' })).rejects.toThrow(/already used/);
    expect((await listDepartments(db)).find((d) => d.id === sci.id)?.staffCount).toBe(1);
    expect((await listStaff(db, { q: 'lab' })).map((r) => r.staff.name)).toEqual(['Neha']);
    expect((await listStaff(db, { type: 'non_teaching' })).length).toBe(1);
    await updateStaff(db, admin, s.id, { empCode: 'E010', name: 'Neha K', designation: 'Lab assistant', staffType: 'non_teaching' });
    expect((await listStaff(db, { departmentId: sci.id })).length).toBe(0);
  });

  it('shows who is class teacher of what', async () => {
    await seed(db);
    const rows = await listStaff(db);
    expect(rows.find((r) => r.staff.name === 'Ravi Teacher')?.classTeacherOf).toBe('Grade 5 A');
  });
});

describe('classes, subjects and timetable', () => {
  it('keeps classes unique and protects classes with students', async () => {
    const { admin, c5 } = await seed(db);
    await expect(createClass(db, admin, { name: 'grade 5', section: 'A' })).rejects.toThrow(/already exist/);
    await expect(deleteClass(db, admin, c5.id)).rejects.toThrow(/Move the students/);
    const list = await listClasses(db);
    expect(list.find((c) => c.id === c5.id)).toMatchObject({ studentCount: 2, classTeacherName: 'Ravi Teacher' });
  });

  it('allocates subjects to teachers and builds a clash-free timetable', async () => {
    const { admin, c5, c6, math, sTeacher, sOther } = await seed(db);
    await allocateSubject(db, admin, { classId: c5.id, subjectId: math.id, teacherId: sTeacher.id });
    await allocateSubject(db, admin, { classId: c5.id, subjectId: math.id, teacherId: sOther.id }); // re-assign, not duplicate
    expect(await classAllocations(db, c5.id)).toMatchObject([{ subjectName: 'Mathematics', teacherName: 'Asha Other' }]);

    const p1 = await createPeriod(db, admin, { label: 'Period 1', startTime: '09:00', endTime: '09:45' });
    const brk = await createPeriod(db, admin, { label: 'Recess', startTime: '09:45', endTime: '10:00', isBreak: 'on' });
    await expect(createPeriod(db, admin, { label: 'Bad', startTime: '09:30', endTime: '09:50' })).rejects.toThrow(/Overlaps/);

    await setTimetableSlot(db, admin, { classId: c5.id, day: 1, periodId: p1.id, subjectId: math.id, teacherId: sTeacher.id });
    await expect(setTimetableSlot(db, admin, { classId: c6.id, day: 1, periodId: p1.id, subjectId: math.id, teacherId: sTeacher.id })).rejects.toThrow(/already has Grade 5/);
    await expect(setTimetableSlot(db, admin, { classId: c6.id, day: 1, periodId: brk.id, subjectId: math.id })).rejects.toThrow(/break/);
    // Replacing the slot in the same class is fine.
    await setTimetableSlot(db, admin, { classId: c5.id, day: 1, periodId: p1.id, subjectId: math.id, teacherId: sOther.id });
    expect(await classTimetable(db, c5.id)).toHaveLength(1);
    expect(await teacherTimetable(db, sOther.id)).toHaveLength(1);
    expect(await teacherTimetable(db, sTeacher.id)).toHaveLength(0);
    const s2 = await createSubject(db, admin, { name: 'Science', code: 'SCI' });
    await expect(createSubject(db, admin, { name: 'Sci 2', code: 'sci' })).rejects.toThrow(/already used/);
    expect(s2.code).toBe('SCI');
  });
});

describe('students and visibility', () => {
  it('each role sees only its students', async () => {
    const { admin, teacher, other, parent, s1, s3 } = await seed(db);
    expect((await listStudents(db, admin)).length).toBe(3);
    expect((await listStudents(db, teacher)).map((r) => r.student.name)).toEqual(['Aarav', 'Diya']);
    expect((await listStudents(db, other)).map((r) => r.student.name)).toEqual(['Kabir']);
    expect((await listStudents(db, parent)).map((r) => r.student.name)).toEqual(['Aarav', 'Diya']);
    await expect(getStudent(db, parent, s3.id)).rejects.toThrow(/permission/);
    await expect(getStudent(db, other, s1.id)).rejects.toThrow(/permission/);
    expect((await getStudent(db, teacher, s1.id)).student.name).toBe('Aarav');
  });

  it('rejects duplicate admission numbers and non-parent links', async () => {
    const { admin, teacher } = await seed(db);
    await expect(createStudent(db, admin, { admissionNo: 'a1', name: 'X' })).rejects.toThrow(/already used/);
    await expect(createStudent(db, admin, { admissionNo: 'Z9', name: 'X', parentUserId: String(teacher.id) })).rejects.toThrow(/Choose a parent/);
    await expect(createStudent(db, teacher, { admissionNo: 'Z9', name: 'X' })).rejects.toThrow(/permission/);
  });
});

describe('settings', () => {
  it('only the admin changes settings', async () => {
    const { admin, principal } = await seed(db);
    await expect(updateSettings(db, principal, { schoolName: 'X', workingDays: ['1'], minAttendancePct: '80', staffLateAfter: '09:00' })).rejects.toThrow(/permission/);
    await updateSettings(db, admin, { schoolName: 'Green Valley', workingDays: ['6', '1', '1'], minAttendancePct: '80', staffLateAfter: '09:00' });
    expect(await getSettings(db)).toMatchObject({ schoolName: 'Green Valley', workingDays: [1, 6], minAttendancePct: 80 });
  });
});
