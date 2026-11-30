/**
 * Fills an EMPTY database with a demo school: staff, classes, timetable, students, parents,
 * three weeks of attendance and a few leave requests.   npm run db:seed
 * Every demo login uses the password "password123".
 */
import { getDb } from '../lib/db';
import { addDays, todayIST } from '../lib/dates';
import type { Actor } from '../lib/services/access';
import { countUsers, createFirstAdmin, createUser } from '../lib/services/users';
import { updateSettings } from '../lib/services/settings';
import { createDepartment, createStaff } from '../lib/services/staff';
import { allocateSubject, createClass, createPeriod, createSubject, setTimetableSlot } from '../lib/services/academics';
import { createStudent } from '../lib/services/students';
import { createHoliday, calendarFor } from '../lib/services/calendar';
import { markClassAttendance, markStaffAttendance } from '../lib/services/attendance';
import { applyStaffLeave, applyStudentLeave, reviewLeave } from '../lib/services/leaves';
import type { StudentStatus } from '../lib/db/schema';

const PW = 'password123';
const FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Krishna', 'Ishaan', 'Shaurya', 'Ananya', 'Diya', 'Aadhya', 'Saanvi', 'Pari', 'Anika', 'Navya', 'Myra', 'Sara', 'Ira', 'Kabir', 'Rohan', 'Meera', 'Tara'];
const LAST = ['Sharma', 'Patil', 'Deshmukh', 'Kulkarni', 'Joshi', 'Pawar', 'Jadhav', 'Shinde', 'More', 'Gaikwad', 'Kale', 'Bhosale'];

/** A repeatable random sequence, so the demo looks the same each time. */
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];

async function main() {
  const db = await getDb();
  if ((await countUsers(db)) > 0) throw new Error('The database already has users. Seed only an empty database.');
  const today = todayIST();

  const adminU = await createFirstAdmin(db, { name: 'School Admin', email: 'admin@school.test', password: PW });
  const admin: Actor = { id: adminU.id, role: 'admin', staffId: null };
  await updateSettings(db, admin, { schoolName: 'Green Valley School', workingDays: ['1', '2', '3', '4', '5', '6'], minAttendancePct: '75', staffLateAfter: '09:15', academicYearStart: `${today.slice(0, 4)}-06-15`, academicYearEnd: `${Number(today.slice(0, 4)) + 1}-04-30` });

  const depts = Object.fromEntries(await Promise.all(['Science', 'Mathematics', 'Languages', 'Administration'].map(async (n) => [n, (await createDepartment(db, admin, { name: n })).id])));
  const staffSpec = [
    ['E001', 'Meera Kulkarni', 'Principal', 'teaching', 'Administration', 'principal@school.test', 'principal'],
    ['E002', 'Ravi Patil', 'Senior Teacher', 'teaching', 'Mathematics', 'ravi@school.test', 'teacher'],
    ['E003', 'Asha Joshi', 'Teacher', 'teaching', 'Science', 'asha@school.test', 'teacher'],
    ['E004', 'Sunil More', 'Teacher', 'teaching', 'Languages', 'sunil@school.test', 'teacher'],
    ['E005', 'Kavita Shinde', 'Teacher', 'teaching', 'Science', 'kavita@school.test', 'teacher'],
    ['E006', 'Prakash Jadhav', 'Office Clerk', 'non_teaching', 'Administration', null, null],
    ['E007', 'Lata Pawar', 'Librarian', 'non_teaching', 'Administration', null, null],
  ] as const;
  const staffIds: number[] = [];
  const actors: Record<string, Actor> = {};
  for (const [code, name, des, type, dept, email, role] of staffSpec) {
    const s = await createStaff(db, admin, { empCode: code, name, designation: des, staffType: type, departmentId: String(depts[dept]), phone: `98${Math.floor(10000000 + rnd() * 89999999)}`, joinDate: '2021-06-15' });
    staffIds.push(s.id);
    if (email && role) {
      const u = await createUser(db, admin, { name, email, password: PW, role }, s.id);
      actors[email] = { id: u.id, role, staffId: s.id };
    }
  }
  const [, ravi, asha, sunil, kavita] = staffIds;

  const subj = Object.fromEntries(await Promise.all([['Mathematics', 'MATH'], ['Science', 'SCI'], ['English', 'ENG'], ['Marathi', 'MAR'], ['Social Studies', 'SST']].map(async ([n, c]) => [c, (await createSubject(db, admin, { name: n, code: c })).id])));
  const teacherOf: Record<string, number> = { MATH: ravi, SCI: asha, ENG: sunil, MAR: sunil, SST: kavita };

  const classes = [];
  for (const [name, section, ct] of [['Grade 5', 'A', ravi], ['Grade 5', 'B', asha], ['Grade 6', 'A', sunil], ['Grade 7', 'A', kavita]] as const) {
    const c = await createClass(db, admin, { name, section, room: `${100 + classes.length + 1}`, classTeacherId: String(ct) });
    classes.push(c);
    for (const code of Object.keys(subj)) await allocateSubject(db, admin, { classId: c.id, subjectId: subj[code], teacherId: teacherOf[code] });
  }

  const times = [['Period 1', '08:30', '09:15'], ['Period 2', '09:15', '10:00'], ['Recess', '10:00', '10:20', true], ['Period 3', '10:20', '11:05'], ['Period 4', '11:05', '11:50'], ['Lunch', '11:50', '12:20', true], ['Period 5', '12:20', '13:05']] as const;
  const periods = [];
  for (const [label, s, e, br] of times) periods.push(await createPeriod(db, admin, { label, startTime: s, endTime: e, isBreak: br ? 'on' : '' }));
  const codes = Object.keys(subj);
  for (const [ci, c] of classes.entries()) {
    for (let day = 1; day <= 6; day++) {
      for (const [pi, p] of periods.filter((p) => !p.isBreak).entries()) {
        if (day === 6 && pi > 2) continue;
        const code = codes[(pi + day + ci) % codes.length];
        await setTimetableSlot(db, admin, { classId: c.id, day, periodId: p.id, subjectId: subj[code], teacherId: teacherOf[code] }).catch(() =>
          setTimetableSlot(db, admin, { classId: c.id, day, periodId: p.id, subjectId: subj[code] }));
      }
    }
  }

  const parents: Actor[] = [];
  for (let i = 0; i < 6; i++) {
    const u = await createUser(db, admin, { name: `${pick(FIRST)} ${LAST[i]}`, email: i === 0 ? 'parent@school.test' : `parent${i + 1}@school.test`, password: PW, role: 'parent' });
    parents.push({ id: u.id, role: 'parent', staffId: null });
  }
  const students: { id: number; classId: number; parent?: Actor; absentee: boolean }[] = [];
  let adm = 1001;
  for (const c of classes) {
    for (let r = 1; r <= 12; r++) {
      const last = pick(LAST);
      const parent = students.length < 12 && students.length % 2 === 0 ? parents[students.length / 2] : undefined;
      const s = await createStudent(db, admin, {
        admissionNo: `GV${adm++}`, rollNo: String(r), name: `${pick(FIRST)} ${last}`, gender: pick(['male', 'female']), classId: String(c.id),
        guardianName: `${pick(FIRST)} ${last}`, guardianPhone: `9${Math.floor(100000000 + rnd() * 899999999)}`, parentUserId: parent ? String(parent.id) : '',
        dob: `${2014 + Math.floor(rnd() * 3)}-0${1 + Math.floor(rnd() * 9)}-1${Math.floor(rnd() * 9)}`,
      });
      students.push({ id: s.id, classId: c.id, parent, absentee: r === 3 || r === 7 });
    }
  }

  await createHoliday(db, admin, { name: 'Diwali vacation', kind: 'vacation', startDate: addDays(today, -40), endDate: addDays(today, -32) });
  await createHoliday(db, admin, { name: 'Republic Day', kind: 'holiday', startDate: `${Number(today.slice(0, 4)) + (today.slice(5) > '01-26' ? 1 : 0)}-01-26` });
  await createHoliday(db, admin, { name: 'Annual Day', kind: 'holiday', startDate: addDays(today, 12) });
  await createHoliday(db, admin, { name: 'Christmas', kind: 'holiday', startDate: `${today.slice(0, 4)}-12-25` });

  // Three weeks of attendance (not today, so there is something to mark).
  const { workingDays } = await calendarFor(db, addDays(today, -24), addDays(today, -1));
  for (const date of workingDays) {
    for (const c of classes) {
      const entries = students.filter((s) => s.classId === c.id).map((s) => {
        const x = rnd();
        const status: StudentStatus = s.absentee ? (x < 0.35 ? 'absent' : x < 0.42 ? 'late' : 'present') : x < 0.05 ? 'absent' : x < 0.1 ? 'late' : x < 0.12 ? 'half_day' : 'present';
        return { studentId: s.id, status, remark: status === 'late' ? 'Bus delay' : null };
      });
      await markClassAttendance(db, admin, c.id, date, entries, today);
    }
    await markStaffAttendance(db, admin, date, staffIds.map((id) => {
      const x = rnd();
      const late = x < 0.1;
      return x > 0.96 ? { staffId: id, status: 'absent' } : { staffId: id, status: late ? 'late' : 'present', checkIn: late ? '09:25' : `08:${10 + Math.floor(rnd() * 15)}`, checkOut: `15:${30 + Math.floor(rnd() * 20)}` };
    }), today);
  }

  // Leave: one approved and one pending for students, one pending for staff.
  const p0 = parents[0];
  const kid = students.find((s) => s.parent?.id === p0.id)!;
  const l1 = await applyStudentLeave(db, p0, kid.id, { leaveType: 'sick', fromDate: addDays(today, -6), toDate: addDays(today, -5), reason: 'Fever, doctor advised rest.' });
  await reviewLeave(db, actors['ravi@school.test'], l1.id, 'approved', 'Get well soon');
  await applyStudentLeave(db, parents[1], students.find((s) => s.parent?.id === parents[1].id)!.id, { leaveType: 'family', fromDate: addDays(today, 3), toDate: addDays(today, 4), reason: 'Family wedding out of town.' });
  await applyStaffLeave(db, actors['asha@school.test'], { leaveType: 'casual', fromDate: addDays(today, 7), toDate: addDays(today, 7), reason: 'Personal work.' });

  console.log(`Demo school ready. Sign in with admin@school.test / ${PW} (also principal@, ravi@, asha@, parent@school.test).`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
