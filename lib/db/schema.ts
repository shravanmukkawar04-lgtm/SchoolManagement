import { sql } from 'drizzle-orm';
import {
  boolean, check, date, index, integer, pgEnum, pgTable, serial, text, time, timestamp, uniqueIndex,
} from 'drizzle-orm/pg-core';

/* ---------- Users & roles ---------- */

export const ROLES = ['admin', 'principal', 'teacher', 'parent'] as const;
export type Role = (typeof ROLES)[number];
export const roleEnum = pgEnum('role', ROLES);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: roleEnum('role').notNull(),
  active: boolean('active').notNull().default(true),
  /** Bumped to sign the user out everywhere (password reset, deactivation). */
  sessionVersion: integer('session_version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('users_email_uq').on(sql`lower(${t.email})`)]);

/* ---------- School settings (one row) ---------- */

export const settings = pgTable('settings', {
  id: integer('id').primaryKey().default(1),
  schoolName: text('school_name').notNull().default('My School'),
  /** ISO weekdays that are working days: 1 = Monday … 7 = Sunday. */
  workingDays: integer('working_days').array().notNull().default(sql`'{1,2,3,4,5,6}'::int[]`),
  /** Students below this attendance percentage are flagged. */
  minAttendancePct: integer('min_attendance_pct').notNull().default(75),
  /** Staff checking in after this time are marked late. */
  staffLateAfter: time('staff_late_after').notNull().default('09:15'),
  academicYearStart: date('academic_year_start'),
  academicYearEnd: date('academic_year_end'),
}, (t) => [check('settings_single_row', sql`${t.id} = 1`)]);

/* ---------- Staff ---------- */

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
}, (t) => [uniqueIndex('departments_name_uq').on(sql`lower(${t.name})`)]);

export const STAFF_TYPES = ['teaching', 'non_teaching'] as const;
export const staffTypeEnum = pgEnum('staff_type', STAFF_TYPES);

export const staff = pgTable('staff', {
  id: serial('id').primaryKey(),
  empCode: text('emp_code').notNull(),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  designation: text('designation').notNull(),
  staffType: staffTypeEnum('staff_type').notNull().default('teaching'),
  departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
  joinDate: date('join_date'),
  /** The login account of this staff member, if they have one. */
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('staff_emp_code_uq').on(sql`lower(${t.empCode})`),
  uniqueIndex('staff_user_uq').on(t.userId),
]);

/* ---------- Classes, subjects, timetable ---------- */

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  /** e.g. "Grade 5" */
  name: text('name').notNull(),
  /** e.g. "A" */
  section: text('section').notNull().default(''),
  room: text('room'),
  classTeacherId: integer('class_teacher_id').references(() => staff.id, { onDelete: 'set null' }),
}, (t) => [uniqueIndex('classes_name_section_uq').on(sql`lower(${t.name})`, sql`lower(${t.section})`)]);

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull(),
}, (t) => [uniqueIndex('subjects_code_uq').on(sql`lower(${t.code})`)]);

/** Which subjects a class studies, and who teaches each. */
export const classSubjects = pgTable('class_subjects', {
  id: serial('id').primaryKey(),
  classId: integer('class_id').notNull().references(() => classes.id, { onDelete: 'cascade' }),
  subjectId: integer('subject_id').notNull().references(() => subjects.id, { onDelete: 'cascade' }),
  teacherId: integer('teacher_id').references(() => staff.id, { onDelete: 'set null' }),
}, (t) => [uniqueIndex('class_subjects_uq').on(t.classId, t.subjectId)]);

/** The bell schedule shared by all classes. */
export const periods = pgTable('periods', {
  id: serial('id').primaryKey(),
  label: text('label').notNull(),
  startTime: time('start_time').notNull(),
  endTime: time('end_time').notNull(),
  isBreak: boolean('is_break').notNull().default(false),
});

export const timetableEntries = pgTable('timetable_entries', {
  id: serial('id').primaryKey(),
  classId: integer('class_id').notNull().references(() => classes.id, { onDelete: 'cascade' }),
  /** ISO weekday, 1 = Monday. */
  day: integer('day').notNull(),
  periodId: integer('period_id').notNull().references(() => periods.id, { onDelete: 'cascade' }),
  subjectId: integer('subject_id').notNull().references(() => subjects.id, { onDelete: 'cascade' }),
  teacherId: integer('teacher_id').references(() => staff.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('tt_class_slot_uq').on(t.classId, t.day, t.periodId),
  // A teacher cannot be in two classes at the same time.
  uniqueIndex('tt_teacher_slot_uq').on(t.teacherId, t.day, t.periodId).where(sql`${t.teacherId} is not null`),
  check('tt_day', sql`${t.day} between 1 and 7`),
]);

/* ---------- Students ---------- */

export const GENDERS = ['male', 'female', 'other'] as const;
export const genderEnum = pgEnum('gender', GENDERS);

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  admissionNo: text('admission_no').notNull(),
  rollNo: integer('roll_no'),
  name: text('name').notNull(),
  gender: genderEnum('gender'),
  dob: date('dob'),
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  guardianName: text('guardian_name'),
  guardianPhone: text('guardian_phone'),
  guardianEmail: text('guardian_email'),
  /** The parent login that can see this student. */
  parentUserId: integer('parent_user_id').references(() => users.id, { onDelete: 'set null' }),
  address: text('address'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('students_admission_uq').on(sql`lower(${t.admissionNo})`),
  index('students_class_idx').on(t.classId),
  index('students_parent_idx').on(t.parentUserId),
]);

/* ---------- Attendance ---------- */

export const STUDENT_STATUSES = ['present', 'absent', 'late', 'half_day', 'leave'] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export const studentStatusEnum = pgEnum('student_status', STUDENT_STATUSES);

export const studentAttendance = pgTable('student_attendance', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id').notNull().references(() => students.id, { onDelete: 'cascade' }),
  /** The class the student was in on that day. */
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  date: date('date').notNull(),
  status: studentStatusEnum('status').notNull(),
  remark: text('remark'),
  markedBy: integer('marked_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('student_att_uq').on(t.studentId, t.date),
  index('student_att_date_idx').on(t.date, t.classId),
]);

export const STAFF_STATUSES = ['present', 'absent', 'late', 'half_day', 'on_leave'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];
export const staffStatusEnum = pgEnum('staff_status', STAFF_STATUSES);

export const staffAttendance = pgTable('staff_attendance', {
  id: serial('id').primaryKey(),
  staffId: integer('staff_id').notNull().references(() => staff.id, { onDelete: 'cascade' }),
  date: date('date').notNull(),
  status: staffStatusEnum('status').notNull(),
  checkIn: time('check_in'),
  checkOut: time('check_out'),
  remark: text('remark'),
  markedBy: integer('marked_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('staff_att_uq').on(t.staffId, t.date), index('staff_att_date_idx').on(t.date)]);

/* ---------- Leave ---------- */

export const LEAVE_TYPES = ['sick', 'casual', 'earned', 'family', 'other'] as const;
export const leaveTypeEnum = pgEnum('leave_type', LEAVE_TYPES);
export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];
export const leaveStatusEnum = pgEnum('leave_status', LEAVE_STATUSES);

export const leaveRequests = pgTable('leave_requests', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id').references(() => students.id, { onDelete: 'cascade' }),
  staffId: integer('staff_id').references(() => staff.id, { onDelete: 'cascade' }),
  leaveType: leaveTypeEnum('leave_type').notNull(),
  fromDate: date('from_date').notNull(),
  toDate: date('to_date').notNull(),
  reason: text('reason').notNull(),
  status: leaveStatusEnum('status').notNull().default('pending'),
  appliedBy: integer('applied_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedBy: integer('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewNote: text('review_note'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('leave_one_person', sql`(${t.studentId} is null) <> (${t.staffId} is null)`),
  check('leave_dates', sql`${t.toDate} >= ${t.fromDate}`),
  index('leave_status_idx').on(t.status),
]);

/* ---------- Holidays ---------- */

export const HOLIDAY_KINDS = ['holiday', 'vacation', 'working_day'] as const;
export const holidayKindEnum = pgEnum('holiday_kind', HOLIDAY_KINDS);

export const holidays = pgTable('holidays', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  kind: holidayKindEnum('kind').notNull().default('holiday'),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
}, (t) => [check('holiday_dates', sql`${t.endDate} >= ${t.startDate}`)]);
