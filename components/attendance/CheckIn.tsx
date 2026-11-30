'use client';

import { LogIn, LogOut } from 'lucide-react';
import { ActionForm, Submit } from '@/components/form';
import { checkInAction } from '@/app/actions';
import { formatTime } from '@/lib/dates';

/** Today's check-in / check-out for the signed-in staff member. */
export function CheckIn({ checkIn, checkOut, status, working, reason }: { checkIn: string | null; checkOut: string | null; status: string | null; working: boolean; reason: string | null }) {
  const label = status === 'on_leave' ? 'On approved leave today' : !working ? `No school today · ${reason}` : checkOut ? 'Day complete' : checkIn ? 'Checked in' : 'Not checked in yet';
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-[14px] font-medium text-ink">{label}</p>
        <p className="mt-1 text-[13px] text-muted">
          In <span className="num text-ink">{formatTime(checkIn)}</span>
          <span className="mx-2 text-line-strong">/</span>
          Out <span className="num text-ink">{formatTime(checkOut)}</span>
          {status === 'late' && <span className="ml-2 text-[#a35200]">· Late</span>}
        </p>
      </div>
      {working && status !== 'on_leave' && !checkOut && (
        <ActionForm action={checkInAction}>
          <input type="hidden" name="kind" value={checkIn ? 'out' : 'in'} />
          <Submit variant={checkIn ? 'secondary' : 'primary'} pendingText="Saving…">
            {checkIn ? <><LogOut className="size-4" /> Check out</> : <><LogIn className="size-4" /> Check in</>}
          </Submit>
        </ActionForm>
      )}
    </div>
  );
}
