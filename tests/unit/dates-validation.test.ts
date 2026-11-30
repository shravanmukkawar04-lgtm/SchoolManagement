import { describe, expect, it } from 'vitest';
import { addDays, eachDay, endOfMonth, formatDate, formatTime, isoWeekday, isValidDate, nowTimeIST, startOfWeek, todayIST } from '@/lib/dates';
import { dayInfo } from '@/lib/services/calendar';
import { attendancePct } from '@/lib/services/reports';
import { holidaySchema, leaveSchema, normalizePhone, parse, periodSchema, studentSchema } from '@/lib/validation';
import { AppError } from '@/lib/errors';

describe('dates', () => {
  it('works in India time', () => {
    expect(todayIST(new Date('2026-11-30T20:00:00Z'))).toBe('2026-12-01');
    expect(nowTimeIST(new Date('2026-11-30T03:50:00Z'))).toBe('09:20');
  });
  it('knows weekdays, weeks and months', () => {
    expect(isoWeekday('2026-11-23')).toBe(1);
    expect(isoWeekday('2026-11-29')).toBe(7);
    expect(startOfWeek('2026-11-29')).toBe('2026-11-23');
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(eachDay('2026-11-29', '2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });
  it('validates and formats', () => {
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(formatDate('2026-11-05')).toBe('5 Nov 2026');
    expect(formatTime('14:05:00')).toBe('2:05 PM');
    expect(formatTime('00:30')).toBe('12:30 AM');
  });
});

describe('school days', () => {
  const week = [1, 2, 3, 4, 5];
  it('treats weekly offs and holidays as non-working', () => {
    expect(dayInfo('2026-11-28', week, [])).toEqual({ working: false, reason: 'Weekly off' });
    expect(dayInfo('2026-11-24', week, [{ name: 'Diwali', kind: 'vacation', startDate: '2026-11-23', endDate: '2026-11-27' }])).toEqual({ working: false, reason: 'Diwali' });
    expect(dayInfo('2026-11-24', week, []).working).toBe(true);
  });
  it('lets a special working day override a weekly off', () => {
    expect(dayInfo('2026-11-28', week, [{ name: 'Makeup Saturday', kind: 'working_day', startDate: '2026-11-28', endDate: '2026-11-28' }]).working).toBe(true);
  });
});

describe('attendance percentage', () => {
  it('counts late as present and half day as half', () => {
    expect(attendancePct({ present: 2, late: 1, halfDay: 2, absent: 1, leave: 0 })).toBe(66.7);
    expect(attendancePct({ present: 3, late: 0, halfDay: 0, absent: 0, leave: 1 })).toBe(75);
  });
  it('is null when nothing was recorded', () => {
    expect(attendancePct({ present: 0, late: 0, halfDay: 0, absent: 0, leave: 0 })).toBeNull();
  });
});

describe('validation', () => {
  it('normalizes phones', () => {
    expect(normalizePhone('+91 98765-43210')).toBe('9876543210');
    expect(normalizePhone('12345')).toBeNull();
  });
  it('reports field errors', () => {
    try {
      parse(studentSchema, { admissionNo: '', name: 'X', guardianPhone: '123', rollNo: 'abc' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect(Object.keys((e as AppError).fieldErrors).sort()).toEqual(['admissionNo', 'guardianPhone', 'rollNo']);
    }
  });
  it('checks date and time ranges', () => {
    expect(() => parse(leaveSchema, { leaveType: 'sick', fromDate: '2026-11-25', toDate: '2026-11-24', reason: 'x' })).toThrow(AppError);
    expect(() => parse(periodSchema, { label: 'P1', startTime: '10:00', endTime: '09:00' })).toThrow(AppError);
    expect(parse(holidaySchema, { name: 'Holi', kind: 'holiday', startDate: '2027-03-22' }).endDate).toBe('2027-03-22');
  });
});
