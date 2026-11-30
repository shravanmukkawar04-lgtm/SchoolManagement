import type { LeaveStatus, StaffStatus, StudentStatus } from '@/lib/db/schema';
import { Badge, type Tone } from './ui';

const STUDENT: Record<StudentStatus, [string, Tone]> = {
  present: ['Present', 'green'], absent: ['Absent', 'red'], late: ['Late', 'amber'], half_day: ['Half day', 'blue'], leave: ['Leave', 'violet'],
};
const STAFF: Record<StaffStatus, [string, Tone]> = {
  present: ['Present', 'green'], absent: ['Absent', 'red'], late: ['Late', 'amber'], half_day: ['Half day', 'blue'], on_leave: ['On leave', 'violet'],
};
const LEAVE: Record<LeaveStatus, [string, Tone]> = {
  pending: ['Pending', 'amber'], approved: ['Approved', 'green'], rejected: ['Rejected', 'red'], cancelled: ['Cancelled', 'gray'],
};

export const StudentStatusBadge = ({ status }: { status: StudentStatus }) => <Badge tone={STUDENT[status][1]} dot>{STUDENT[status][0]}</Badge>;
export const StaffStatusBadge = ({ status }: { status: StaffStatus }) => <Badge tone={STAFF[status][1]} dot>{STAFF[status][0]}</Badge>;
export const LeaveStatusBadge = ({ status }: { status: LeaveStatus }) => <Badge tone={LEAVE[status][1]}>{LEAVE[status][0]}</Badge>;
