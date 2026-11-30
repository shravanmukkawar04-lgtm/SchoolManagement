import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DB } from '@/lib/db';
import { makeDb, MON, reset, SAT, seed, TUE, WED } from '../helpers';
import { checkIn, checkOut, classRegister, markClassAttendance, markStaffAttendance, staffRegister } from '@/lib/services/attendance';
import { applyStaffLeave, applyStudentLeave, cancelLeave, listLeaves, pendingLeaveCount, reviewLeave } from '@/lib/services/leaves';
import { createHoliday } from '@/lib/services/calendar';
import { dailyClassSummary, dailyTrend, lowAttendance, staffRangeReport, studentRangeReport } from '@/lib/services/reports';

let db: DB;
beforeAll(async () => { db = await makeDb(); });
beforeEach(async () => { await reset(db); });

const TODAY = '2026-11-27'; // Friday

describe('student attendance', () => {
  it('the class teacher marks the whole class; others cannot', async () => {
    const { teacher, other, parent, c5, s1, s2 } = await seed(db);
    const entries = [{ studentId: s1.id, status: 'present' }, { studentId: s2.id, status: 'late', remark: 'Bus' }];
    await expect(markClassAttendance(db, other, c5.id, MON, entries, TODAY)).rejects.toThrow(/permission/);
    await expect(markClassAttendance(db, parent, c5.id, MON, entries, TODAY)).rejects.toThrow(/permission/);
    await expect(markClassAttendance(db, teacher, c5.id, MON, entries.slice(0, 1), TODAY)).rejects.toThrow(/Mark all students/);
    await markClassAttendance(db, teacher, c5.id, MON, entries, TODAY);
    // Saving again corrects, not duplicates.
    await markClassAttendance(db, teacher, c5.id, MON, [{ studentId: s1.id, status: 'absent' }, { studentId: s2.id, status: 'late' }], TODAY);
    const reg = await classRegister(db, teacher, c5.id, MON);
    expect(reg.marked).toBe(true);
    expect(reg.rows.map((r) => r.status)).toEqual(['absent', 'late']);
  });

  it('refuses future dates, non-school days, other classes\' students and old edits by teachers', async () => {
    const { admin, teacher, c5, s1, s2, s3 } = await seed(db);
    const all = [{ studentId: s1.id, status: 'present' }, { studentId: s2.id, status: 'present' }];
    await expect(markClassAttendance(db, teacher, c5.id, '2026-11-30', all, TODAY)).rejects.toThrow(/future/);
    await expect(markClassAttendance(db, teacher, c5.id, SAT, all, '2026-11-30')).rejects.toThrow(/Weekly off/);
    await createHoliday(db, admin, { name: 'Founders Day', kind: 'holiday', startDate: WED });
    await expect(markClassAttendance(db, teacher, c5.id, WED, all, TODAY)).rejects.toThrow(/Founders Day/);
    await expect(markClassAttendance(db, teacher, c5.id, MON, [...all, { studentId: s3.id, status: 'present' }], TODAY)).rejects.toThrow(/not in this class/);
    await expect(markClassAttendance(db, teacher, c5.id, '2026-11-02', all, TODAY)).rejects.toThrow(/older than 7 days/);
    await markClassAttendance(db, admin, c5.id, '2026-11-02', all, TODAY);
  });
});

describe('leave', () => {
  it('a parent applies for a child; the class teacher approves and the days become leave', async () => {
    const { parent, teacher, other, c5, s1, s2, s3 } = await seed(db);
    await expect(applyStudentLeave(db, parent, s3.id, { leaveType: 'sick', fromDate: MON, toDate: TUE, reason: 'Fever' })).rejects.toThrow(/permission/);
    // Friday to Monday: only Friday and Monday are school days.
    const l = await applyStudentLeave(db, parent, s1.id, { leaveType: 'sick', fromDate: '2026-11-27', toDate: '2026-11-30', reason: 'Fever' });
    await expect(applyStudentLeave(db, parent, s1.id, { leaveType: 'sick', fromDate: '2026-11-30', toDate: '2026-11-30', reason: 'Again' })).rejects.toThrow(/Overlaps|already a pending/);
    expect(await pendingLeaveCount(db, teacher)).toBe(1);
    expect(await pendingLeaveCount(db, other)).toBe(0);
    await expect(reviewLeave(db, other, l.id, 'approved')).rejects.toThrow(/permission/);
    await expect(reviewLeave(db, parent, l.id, 'approved')).rejects.toThrow(/permission/);
    await reviewLeave(db, teacher, l.id, 'approved', 'Get well soon');
    await expect(reviewLeave(db, teacher, l.id, 'rejected')).rejects.toThrow(/already approved/);

    const reg = await classRegister(db, teacher, c5.id, '2026-11-27');
    expect(reg.rows.find((r) => r.student.id === s1.id)).toMatchObject({ status: 'leave', onLeave: true });
    // A register with only approved leave in it still counts as not taken.
    expect((await dailyClassSummary(db, '2026-11-27')).find((c) => c.id === c5.id)?.marked).toBe(false);
    const rep = await studentRangeReport(db, { from: '2026-11-27', to: '2026-11-30', studentIds: [s1.id] });
    expect(rep[0]).toMatchObject({ leave: 2, days: 2 });

    const parentView = await listLeaves(db, parent);
    expect(parentView).toHaveLength(1);
    expect(parentView[0]).toMatchObject({ canDecide: false, canCancel: false, reviewedByName: 'Ravi' });
    const l2 = await applyStudentLeave(db, parent, s2.id, { leaveType: 'family', fromDate: '2026-12-01', toDate: '2026-12-01', reason: 'Wedding' });
    await cancelLeave(db, parent, l2.id);
    expect((await listLeaves(db, teacher, { status: 'cancelled' })).length).toBe(1);
  });

  it('staff leave is approved by the principal, never by oneself', async () => {
    const { principal, admin, teacher, sTeacher } = await seed(db);
    const l = await applyStaffLeave(db, teacher, { leaveType: 'casual', fromDate: TUE, toDate: TUE, reason: 'Personal' });
    await expect(reviewLeave(db, teacher, l.id, 'approved')).rejects.toThrow(/permission/);
    const own = await applyStaffLeave(db, principal, { leaveType: 'casual', fromDate: TUE, toDate: TUE, reason: 'Personal' });
    await expect(reviewLeave(db, principal, own.id, 'approved')).rejects.toThrow(/permission/);
    await reviewLeave(db, admin, own.id, 'rejected', 'Inspection day');
    await reviewLeave(db, principal, l.id, 'approved');
    const reg = await staffRegister(db, admin, TUE);
    expect(reg.rows.find((r) => r.staff.id === sTeacher.id)?.record?.status).toBe('on_leave');
    expect((await listLeaves(db, teacher)).map((r) => r.leave.status)).toEqual(['approved']);
  });
});

describe('staff attendance', () => {
  it('check-in after the late time is late; check-out needs check-in; no double check-in', async () => {
    const { teacher, other, admin } = await seed(db);
    // 09:30 IST on Monday
    const r = await checkIn(db, teacher, new Date('2026-11-23T04:00:00Z'));
    expect(r).toMatchObject({ status: 'late', checkIn: '09:30:00' });
    await expect(checkIn(db, teacher, new Date('2026-11-23T04:10:00Z'))).rejects.toThrow(/already checked in/);
    await expect(checkOut(db, other, new Date('2026-11-23T10:00:00Z'))).rejects.toThrow(/Check in first/);
    const early = await checkIn(db, other, new Date('2026-11-23T03:20:00Z'));
    expect(early.status).toBe('present');
    const out = await checkOut(db, teacher, new Date('2026-11-23T10:30:00Z'));
    expect(out.checkOut).toBe('16:00:00');
    await expect(checkOut(db, teacher, new Date('2026-11-23T11:00:00Z'))).rejects.toThrow(/already checked out/);
    await expect(checkIn(db, { ...admin }, new Date('2026-11-23T04:00:00Z'))).rejects.toThrow(/not linked/);
    await expect(checkIn(db, teacher, new Date('2026-11-28T04:00:00Z'))).rejects.toThrow(/not a school day/);
  });

  it('the principal marks and corrects staff attendance', async () => {
    const { principal, teacher, sTeacher, sOther } = await seed(db);
    await expect(markStaffAttendance(db, teacher, MON, [], TODAY)).rejects.toThrow(/permission/);
    await expect(markStaffAttendance(db, principal, MON, [{ staffId: sTeacher.id, status: 'present', checkIn: '10:00', checkOut: '09:00' }], TODAY)).rejects.toThrow(/after check-in/);
    await markStaffAttendance(db, principal, MON, [
      { staffId: sTeacher.id, status: 'present', checkIn: '08:55', checkOut: '15:30' },
      { staffId: sOther.id, status: 'absent', checkIn: '09:00' },
    ], TODAY);
    const reg = await staffRegister(db, principal, MON);
    expect(reg.rows.find((r) => r.staff.id === sOther.id)?.record).toMatchObject({ status: 'absent', checkIn: null });
    const rep = await staffRangeReport(db, { from: MON, to: MON });
    expect(rep.find((r) => r.id === sTeacher.id)).toMatchObject({ present: 1, pct: 100 });
  });
});

describe('reports', () => {
  it('daily, range, trend and below-threshold', async () => {
    const { admin, teacher, c5, c6, s1, s2, s3 } = await seed(db);
    await markClassAttendance(db, teacher, c5.id, MON, [{ studentId: s1.id, status: 'present' }, { studentId: s2.id, status: 'absent' }], TODAY);
    await markClassAttendance(db, teacher, c5.id, TUE, [{ studentId: s1.id, status: 'half_day' }, { studentId: s2.id, status: 'absent' }], TODAY);
    await markClassAttendance(db, admin, c6.id, MON, [{ studentId: s3.id, status: 'late' }], TODAY);

    const daily = await dailyClassSummary(db, MON);
    expect(daily.find((c) => c.id === c5.id)).toMatchObject({ strength: 2, present: 1, absent: 1, marked: true, pct: 50 });
    expect(daily.find((c) => c.id === c6.id)).toMatchObject({ late: 1, pct: 100 });
    expect((await dailyClassSummary(db, TUE)).find((c) => c.id === c6.id)?.marked).toBe(false);

    const range = await studentRangeReport(db, { from: MON, to: TUE, classId: c5.id });
    expect(range.map((r) => [r.name, r.pct])).toEqual([['Aarav', 75], ['Diya', 0]]);

    const low = await lowAttendance(db, { from: MON, to: WED, threshold: 75 });
    expect(low.map((r) => r.name)).toEqual(['Diya']);
    expect((await lowAttendance(db, { from: MON, to: WED, threshold: 80, classIds: [c5.id] })).map((r) => r.name)).toEqual(['Diya', 'Aarav']);

    const trend = await dailyTrend(db, MON, SAT);
    expect(trend.map((t) => t.date)).toEqual([MON, TUE, WED, '2026-11-26', '2026-11-27']);
    expect(trend[0].pct).toBe(66.7);
    expect(trend[2].pct).toBeNull();
  });
});
