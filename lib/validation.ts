import { z } from 'zod';
import { AppError } from './errors';
import { isValidDate, isValidTime } from './dates';
import { GENDERS, HOLIDAY_KINDS, LEAVE_TYPES, ROLES, STAFF_TYPES } from './db/schema';

/* ---------- Building blocks ---------- */

/** Form fields arrive as strings; an empty one means "not given". */
const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : typeof v === 'string' ? v.trim() : v);

const req = (label: string, max = 200) =>
  z.preprocess(blank, z.string({ error: `${label} is required` }).min(1, `${label} is required`).max(max, `${label} must be ${max} characters or fewer`));

const opt = (label: string, max = 500) =>
  z.preprocess(blank, z.string().max(max, `${label} must be ${max} characters or fewer`).optional()).transform((v) => v ?? null);

/** Indian phone: 10 digits, optionally written with +91, 0, spaces or dashes. Stored as 10 digits. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/[\s\-()]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.startsWith('91') && d.length === 12) d = d.slice(2);
  else if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  return /^\d{10}$/.test(d) ? d : null;
}

const phone = (label: string) =>
  z.preprocess(blank, z.string().optional()).transform((v, ctx) => {
    if (v === undefined) return null;
    const n = normalizePhone(v);
    if (!n) {
      ctx.addIssue({ code: 'custom', message: `${label} must be a 10-digit number` });
      return z.NEVER;
    }
    return n;
  });

const emailBase = (label: string) => z.string().max(200).email(`${label} is not a valid email`).transform((s) => s.toLowerCase());
const reqEmail = (label: string) => z.preprocess(blank, z.string({ error: `${label} is required` }).pipe(emailBase(label)));
const optEmail = (label: string) => z.preprocess(blank, emailBase(label).optional()).transform((v) => v ?? null);

export const dateField = (label: string, required: boolean) =>
  z.preprocess(blank, required ? z.string({ error: `${label} is required` }) : z.string().optional())
    .refine((v) => v === undefined || isValidDate(v), `${label} is not a valid date`)
    .transform((v) => (v ?? null) as string);

const timeField = (label: string, required: boolean) =>
  z.preprocess(blank, required ? z.string({ error: `${label} is required` }) : z.string().optional())
    .refine((v) => v === undefined || isValidTime(v), `${label} is not a valid time`)
    .transform((v) => (v ? v.slice(0, 5) : null) as string);

export const idField = (label: string) =>
  z.preprocess((v) => (blank(v) === undefined ? undefined : Number(v)), z.number({ error: `Choose a ${label}` }).int().positive(`Choose a ${label}`));

const optId = z.preprocess((v) => (blank(v) === undefined ? undefined : Number(v)), z.number().int().positive().optional()).transform((v) => v ?? null);

const checkbox = z.preprocess((v) => v === true || v === 'on' || v === 'true' || v === '1', z.boolean());

/* ---------- Schemas ---------- */

export const passwordSchema = z.object({
  password: z.string({ error: 'Password is required' }).min(8, 'Password must be at least 8 characters').max(200),
});

export const userSchema = z.object({
  name: req('Name', 100),
  email: reqEmail('Email'),
  password: passwordSchema.shape.password,
  role: z.enum(ROLES, { error: 'Choose a role' }).optional(),
});

export const userUpdateSchema = z.object({
  name: req('Name', 100),
  email: reqEmail('Email'),
  role: z.enum(ROLES, { error: 'Choose a role' }),
});

export const departmentSchema = z.object({ name: req('Name', 100), description: opt('Description') });

export const staffSchema = z.object({
  empCode: req('Employee code', 30),
  name: req('Name', 100),
  email: optEmail('Email'),
  phone: phone('Phone'),
  designation: req('Designation', 100),
  staffType: z.enum(STAFF_TYPES, { error: 'Choose a staff type' }),
  departmentId: optId,
  joinDate: dateField('Joining date', false),
});

export const classSchema = z.object({
  name: req('Class name', 50),
  section: z.preprocess(blank, z.string().max(10).optional()).transform((v) => (v ?? '').toUpperCase()),
  room: opt('Room', 30),
  classTeacherId: optId,
});

export const subjectSchema = z.object({ name: req('Subject name', 100), code: req('Code', 20).transform((s) => s.toUpperCase()) });

export const classSubjectSchema = z.object({ classId: idField('class'), subjectId: idField('subject'), teacherId: optId });

export const periodSchema = z.object({
  label: req('Label', 40),
  startTime: timeField('Start time', true),
  endTime: timeField('End time', true),
  isBreak: checkbox,
}).refine((p) => p.endTime > p.startTime, { message: 'End time must be after start time', path: ['endTime'] });

export const timetableSchema = z.object({
  classId: idField('class'),
  day: z.preprocess(Number, z.number().int().min(1).max(7)),
  periodId: idField('period'),
  subjectId: idField('subject'),
  teacherId: optId,
});

export const studentSchema = z.object({
  admissionNo: req('Admission number', 30),
  rollNo: z.preprocess((v) => (blank(v) === undefined ? undefined : Number(v)), z.number({ error: 'Roll number must be a number' }).int().positive('Roll number must be positive').max(9999).optional()).transform((v) => v ?? null),
  name: req('Name', 100),
  gender: z.preprocess(blank, z.enum(GENDERS).optional()).transform((v) => v ?? null),
  dob: dateField('Date of birth', false),
  classId: optId,
  guardianName: opt('Guardian name', 100),
  guardianPhone: phone('Guardian phone'),
  guardianEmail: optEmail('Guardian email'),
  parentUserId: optId,
  address: opt('Address'),
});

export const leaveSchema = z.object({
  leaveType: z.enum(LEAVE_TYPES, { error: 'Choose a leave type' }),
  fromDate: dateField('From date', true),
  toDate: dateField('To date', true),
  reason: req('Reason', 500),
}).refine((l) => l.toDate >= l.fromDate, { message: 'To date must be on or after the from date', path: ['toDate'] });

export const holidaySchema = z.object({
  name: req('Name', 100),
  kind: z.enum(HOLIDAY_KINDS, { error: 'Choose a type' }),
  startDate: dateField('Start date', true),
  endDate: dateField('End date', false),
}).transform((h) => ({ ...h, endDate: h.endDate ?? h.startDate }))
  .refine((h) => h.endDate >= h.startDate, { message: 'End date must be on or after the start date', path: ['endDate'] });

export const settingsSchema = z.object({
  schoolName: req('School name', 120),
  workingDays: z.array(z.preprocess(Number, z.number().int().min(1).max(7))).min(1, 'Choose at least one working day'),
  minAttendancePct: z.preprocess(Number, z.number({ error: 'Enter a percentage' }).int('Enter a whole number').min(1, 'Must be 1–100').max(100, 'Must be 1–100')),
  staffLateAfter: timeField('Late after', true),
  academicYearStart: dateField('Academic year start', false),
  academicYearEnd: dateField('Academic year end', false),
});

/* ---------- Helpers ---------- */

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const fieldErrors: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join('.') || '_';
    fieldErrors[key] ??= issue.message;
  }
  throw new AppError('Please correct the highlighted fields', fieldErrors);
}

export function formToObject(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === 'string' && !k.startsWith('$')) o[k] = v;
  return o;
}
