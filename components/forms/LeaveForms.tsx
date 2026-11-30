'use client';

import { useState } from 'react';
import { FormDialog, Modal, ModalFooter } from '@/components/Modal';
import { ActionForm, SelectField, Submit, TextArea, TextField } from '@/components/form';
import { btnClass } from '@/components/btn';
import { applyLeaveAction, reviewLeaveAction } from '@/app/actions';

const TYPES = [
  { value: 'sick', label: 'Sick' }, { value: 'casual', label: 'Casual' }, { value: 'earned', label: 'Earned' }, { value: 'family', label: 'Family' }, { value: 'other', label: 'Other' },
];

/** Apply for leave: for yourself (staff) or for a student (parent, class teacher, manager). */
export function ApplyLeaveDialog({ students, canSelf, defaultStudent, openInitially, today }: {
  students: { value: number; label: string }[]; canSelf: boolean; defaultStudent?: number; openInitially?: boolean; today: string;
}) {
  const [who, setWho] = useState<'self' | 'student'>(canSelf && !defaultStudent ? 'self' : 'student');
  const [open, setOpen] = useState(!!openInitially);
  return (
    <>
      <button type="button" className={btnClass('primary')} onClick={() => setOpen(true)}>Apply for leave</button>
      {open && (
        <Modal title="Apply for leave" subtitle="The request goes to the class teacher or principal for approval." onClose={() => setOpen(false)}>
          <ActionForm action={applyLeaveAction} onSuccess={() => setOpen(false)}>
            <input type="hidden" name="for" value={who} />
            <div className="space-y-4">
              {canSelf && students.length > 0 && (
                <div className="grid grid-cols-2 gap-1 rounded-md bg-subtle p-1" role="radiogroup">
                  {(['self', 'student'] as const).map((w) => (
                    <button key={w} type="button" role="radio" aria-checked={who === w} onClick={() => setWho(w)}
                      className={`h-8 rounded text-[13px] font-medium ${who === w ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}>{w === 'self' ? 'For myself' : 'For a student'}</button>
                  ))}
                </div>
              )}
              {who === 'student' && <SelectField name="studentId" label="Student" required placeholder="Choose…" options={students} defaultValue={defaultStudent ?? (students.length === 1 ? students[0].value : '')} />}
              <SelectField name="leaveType" label="Type" required options={TYPES} defaultValue="sick" />
              <div className="grid grid-cols-2 gap-4">
                <TextField name="fromDate" label="From" type="date" required defaultValue={today} />
                <TextField name="toDate" label="To" type="date" required defaultValue={today} />
              </div>
              <TextArea name="reason" label="Reason" required rows={3} />
            </div>
            <ModalFooter>
              <button type="button" className={btnClass('secondary')} onClick={() => setOpen(false)}>Cancel</button>
              <Submit>Submit request</Submit>
            </ModalFooter>
          </ActionForm>
        </Modal>
      )}
    </>
  );
}

export function ReviewLeaveDialog({ id, who, dates }: { id: number; who: string; dates: string }) {
  return (
    <div className="flex justify-end gap-2">
      <Decide id={id} who={who} dates={dates} decision="rejected" />
      <Decide id={id} who={who} dates={dates} decision="approved" />
    </div>
  );
}

function Decide({ id, who, dates, decision }: { id: number; who: string; dates: string; decision: 'approved' | 'rejected' }) {
  const approve = decision === 'approved';
  return (
    <FormDialog trigger={approve ? 'Approve' : 'Reject'} variant={approve ? 'primary' : 'secondary'} size="sm" action={reviewLeaveAction}
      title={approve ? 'Approve leave?' : 'Reject leave?'} subtitle={`${who} · ${dates}`} submitLabel={approve ? 'Approve' : 'Reject'} submitVariant={approve ? 'primary' : 'danger'}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      {approve && <p className="text-[13.5px] text-muted">Every school day in this range will be marked as leave in the attendance register.</p>}
      <TextArea name="note" label="Note (optional)" rows={2} />
    </FormDialog>
  );
}
