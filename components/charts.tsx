import { formatDayShort } from '@/lib/dates';

/** Daily attendance as vertical bars. Days without records show as an empty track. */
export function TrendBars({ data, threshold }: { data: { date: string; pct: number | null }[]; threshold?: number }) {
  if (!data.length) return <p className="py-10 text-center text-[13px] text-muted">No school days in this period.</p>;
  return (
    <div>
      <div className="relative flex h-40 items-end gap-1.5">
        {threshold !== undefined && (
          <div className="pointer-events-none absolute inset-x-0 z-[1] border-t border-dashed border-[#f97066]" style={{ bottom: `${threshold}%` }}>
            <span className="absolute -top-4 right-0 text-[10.5px] text-[#d93036]">{threshold}%</span>
          </div>
        )}
        {data.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-1 items-end rounded-[4px] bg-[#f5f8ff]">
            {d.pct !== null && (
              <div className={`w-full rounded-[4px] ${threshold !== undefined && d.pct < threshold ? 'bg-[#fda29b]' : 'bg-gradient-to-t from-[#84adff] to-[#b2ccff]'} transition-opacity group-hover:opacity-80`} style={{ height: `${Math.max(2, d.pct)}%` }} />
            )}
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11.5px] text-white group-hover:block">
              {formatDayShort(d.date)} · {d.pct === null ? 'Not taken' : `${d.pct}%`}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-faint">
        <span>{formatDayShort(data[0].date)}</span>
        <span>{formatDayShort(data[data.length - 1].date)}</span>
      </div>
    </div>
  );
}

/** A thin stacked bar of status counts with a legend. */
export function StackBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-subtle">
        {total > 0 && parts.map((p) => p.value > 0 && <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
            <span className="size-2 rounded-full" style={{ background: p.color }} />{p.label} <span className="num font-medium text-ink">{p.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export const STATUS_COLORS = { present: '#32d583', late: '#fdb022', halfDay: '#53b1fd', leave: '#9b8afb', absent: '#f97066', notMarked: '#e4e7ec' };
