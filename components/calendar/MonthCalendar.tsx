import Link from 'next/link';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, endOfMonth, isoWeekday } from '@/lib/dates';

export type CalTone = 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'rose' | 'gray' | 'off';

/** Light fills for calendar cells. */
const TONE: Record<CalTone, { cell: string; dot: string; text: string }> = {
  green: { cell: 'bg-[#ecfdf3] border-[#d1fadf]', dot: 'bg-[#32d583]', text: 'text-[#067647]' },
  red: { cell: 'bg-[#fef3f2] border-[#fee4e2]', dot: 'bg-[#f97066]', text: 'text-[#b42318]' },
  amber: { cell: 'bg-[#fffaeb] border-[#fef0c7]', dot: 'bg-[#fdb022]', text: 'text-[#b54708]' },
  blue: { cell: 'bg-[#eff8ff] border-[#d1e9ff]', dot: 'bg-[#53b1fd]', text: 'text-[#175cd3]' },
  violet: { cell: 'bg-[#f4f3ff] border-[#e9e5ff]', dot: 'bg-[#9b8afb]', text: 'text-[#5925dc]' },
  rose: { cell: 'bg-[#fff1f3] border-[#ffe4e8]', dot: 'bg-[#fd6f8e]', text: 'text-[#c01048]' },
  gray: { cell: 'bg-white border-line', dot: 'bg-[#d0d5dd]', text: 'text-muted' },
  off: { cell: 'border-line bg-[repeating-linear-gradient(135deg,#fafafa,#fafafa_5px,#f4f4f5_5px,#f4f4f5_10px)]', dot: 'bg-[#d0d5dd]', text: 'text-faint' },
};

export type CalDay = { tone: CalTone; label?: string | null; title?: string };

export const monthOf = (s?: string, fallback?: string) => (s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : fallback!.slice(0, 7));
const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A month grid (Monday first). `days` colours each date; `href` builds the link for another month.
 */
export function MonthCalendar({ month, today, days, href, legend, compact }: {
  month: string; today: string; days: Record<string, CalDay>; href: (month: string) => string;
  legend?: { tone: CalTone; label: string }[]; compact?: boolean;
}) {
  const first = `${month}-01`;
  const last = endOfMonth(first);
  const start = addDays(first, 1 - isoWeekday(first));
  const end = addDays(last, 7 - isoWeekday(last));
  const cells: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
  const [y, m] = month.split('-').map(Number);
  const nav = 'grid size-8 place-items-center rounded-md border border-line bg-white text-muted transition-colors hover:bg-subtle hover:text-ink';

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold tracking-tight">{MONTHS[m - 1]} <span className="font-normal text-muted">{y}</span></h3>
        <div className="flex items-center gap-1">
          <Link href={href(shiftMonth(month, -1))} aria-label="Previous month" className={nav} scroll={false}><ChevronLeft className="size-4" /></Link>
          <Link href={href(today.slice(0, 7))} className="h-8 rounded-md border border-line bg-white px-3 text-[13px] leading-[30px] text-body hover:bg-subtle" scroll={false}>Today</Link>
          <Link href={href(shiftMonth(month, 1))} aria-label="Next month" className={nav} scroll={false}><ChevronRight className="size-4" /></Link>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="pb-1 text-center text-[11.5px] font-medium text-faint">{d}</div>)}
        {cells.map((date) => {
          const inMonth = date.slice(0, 7) === month;
          const info = days[date];
          const t = TONE[info?.tone ?? 'gray'];
          const isToday = date === today;
          return (
            <div key={date} title={info?.title ?? info?.label ?? undefined}
              className={clsx('relative flex flex-col rounded-lg border p-1.5 transition-colors', compact ? 'h-14' : 'h-12 sm:h-[76px] sm:p-2',
                inMonth ? t.cell : 'border-transparent bg-transparent', isToday && 'ring-2 ring-[#84adff] ring-offset-1')}>
              <span className={clsx('num text-[12.5px] font-medium', !inMonth ? 'text-line-strong' : isToday ? 'text-[#175cd3]' : 'text-ink')}>{Number(date.slice(8))}</span>
              {inMonth && info?.label && (
                <span className={clsx('mt-auto flex items-center gap-1 truncate text-[11px] font-medium', t.text)}>
                  <span className={clsx('size-2 shrink-0 rounded-full sm:size-1.5', t.dot)} />
                  <span className="hidden truncate sm:inline">{info.label}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {legend && (
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5">
          {legend.map((l) => <span key={l.label} className="inline-flex items-center gap-1.5 text-[12px] text-muted"><span className={clsx('size-3 rounded border', TONE[l.tone].cell)} />{l.label}</span>)}
        </div>
      )}
    </div>
  );
}
