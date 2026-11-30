import Link from 'next/link';
import clsx from 'clsx';
import { btnClass, type BtnVariant } from './btn';

export { clsx, btnClass, type BtnVariant };

export function PageHeader({ title, subtitle, actions, back }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-8">
      {back && <Link href={back.href} className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted transition-colors hover:text-ink">← {back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[14px] text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ title, description, actions, children, className, padded = true }: { title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={clsx('min-w-0 overflow-hidden rounded-lg border border-line bg-surface', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={clsx('num mt-2 text-[28px] font-semibold leading-none tracking-tight', tone === 'good' ? 'text-[#0a7d4b]' : tone === 'bad' ? 'text-[#d93036]' : tone === 'warn' ? 'text-[#b45309]' : 'text-ink')}>{value}</p>
      {hint && <p className="mt-2 text-[12.5px] text-muted">{hint}</p>}
    </div>
  );
}

export function LinkButton({ href, variant = 'primary', size = 'md', children, className, ...rest }: { href: string; variant?: BtnVariant; size?: 'sm' | 'md'; children: React.ReactNode; className?: string } & Omit<React.ComponentProps<typeof Link>, 'href' | 'className'>) {
  return <Link href={href} className={clsx(btnClass(variant, size), className)} {...rest}>{children}</Link>;
}

export type Tone = 'gray' | 'green' | 'red' | 'amber' | 'blue' | 'violet';
const TONE: Record<Tone, string> = {
  gray: 'bg-subtle text-body border-line',
  green: 'bg-[#ecfdf3] text-[#0a7d4b] border-[#cdeedb]',
  red: 'bg-[#fff1f1] text-[#d93036] border-[#fbd5d6]',
  amber: 'bg-[#fffbeb] text-[#a35200] border-[#fbe5b6]',
  blue: 'bg-[#f0f7ff] text-[#0060d1] border-[#cfe3fd]',
  violet: 'bg-[#f7f3ff] text-[#6e3ad6] border-[#e3d7fc]',
};

export function Badge({ tone = 'gray', children, dot }: { tone?: Tone; children: React.ReactNode; dot?: boolean }) {
  return (
    <span className={clsx('inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-[12px] font-medium', TONE[tone])}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Empty({ title, children, action, icon }: { title: string; children?: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-11 place-items-center rounded-full border border-line bg-canvas text-muted">
        {icon ?? <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 7h16M4 12h16M4 17h10" strokeLinecap="round" /></svg>}
      </div>
      <p className="font-medium text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-[13px] text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function DL({ items, cols = 2 }: { items: [string, React.ReactNode][]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={clsx('grid gap-x-8 gap-y-5', cols === 1 ? '' : cols === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[12.5px] text-muted">{k}</dt>
          <dd className="mt-1 break-words text-ink">{v === null || v === undefined || v === '' ? <span className="text-faint">—</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Link-based tabs that keep the rest of the query string. */
export function Tabs({ items, active }: { items: { key: string; label: React.ReactNode; href: string }[]; active: string }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? 'page' : undefined}
          className={clsx('-mb-px whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-[14px] transition-colors',
            t.key === active ? 'border-ink font-medium text-ink' : 'border-transparent text-muted hover:text-ink')}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className={clsx('inline-grid shrink-0 place-items-center rounded-full font-medium text-white', size === 'sm' ? 'size-6 text-[10px]' : size === 'lg' ? 'size-14 text-[18px]' : 'size-8 text-[12px]')}
      style={{ background: `linear-gradient(135deg, hsl(${h} 70% 60%), hsl(${(h + 40) % 360} 70% 45%))` }}>
      {initials}
    </span>
  );
}

export function Pct({ value, threshold }: { value: number | null; threshold?: number }) {
  if (value === null) return <span className="text-faint">—</span>;
  const low = threshold !== undefined && value < threshold;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-subtle">
        <span className={clsx('block h-full rounded-full', low ? 'bg-[#e5484d]' : value >= 90 ? 'bg-[#0a7d4b]' : 'bg-ink')} style={{ width: `${Math.min(100, value)}%` }} />
      </span>
      <span className={clsx('num text-[13px] font-medium', low ? 'text-[#d93036]' : 'text-ink')}>{value}%</span>
    </span>
  );
}

export const phoneFmt = (p: string | null | undefined) => (p && p.length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : p ?? '');

/** A table inside a card, scrolling sideways on small screens. */
export function TableCard({ title, description, actions, children, footer }: { title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <Card title={title} description={description} actions={actions} padded={false}>
      <div className="overflow-x-auto">{children}</div>
      {footer}
    </Card>
  );
}
