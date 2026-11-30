'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import {
  BarChart3, BookOpen, Building2, CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, LayoutGrid,
  Settings, ShieldCheck, Sun, Users, UserRoundCheck,
} from 'lucide-react';
import type { Role } from '@/lib/db/schema';

type Item = { href: string; label: string; icon: typeof Users; roles: Role[] | 'all'; badge?: number };

const M: Role[] = ['admin', 'principal'];

const GROUPS: { label?: string; items: Item[] }[] = [
  { items: [{ href: '/', label: 'Overview', icon: LayoutGrid, roles: 'all' }] },
  {
    label: 'Attendance',
    items: [
      { href: '/attendance', label: 'Student attendance', icon: ClipboardCheck, roles: ['admin', 'principal', 'teacher'] },
      { href: '/staff-attendance', label: 'Staff attendance', icon: UserRoundCheck, roles: 'all' },
      { href: '/leaves', label: 'Leave', icon: CalendarRange, roles: 'all' },
      { href: '/reports', label: 'Reports', icon: BarChart3, roles: ['admin', 'principal', 'teacher'] },
    ],
  },
  {
    label: 'School',
    items: [
      { href: '/students', label: 'Students', icon: GraduationCap, roles: 'all' },
      { href: '/staff', label: 'Staff', icon: Users, roles: M },
      { href: '/classes', label: 'Classes', icon: Building2, roles: M },
      { href: '/subjects', label: 'Subjects', icon: BookOpen, roles: M },
      { href: '/timetable', label: 'Timetable', icon: CalendarDays, roles: 'all' },
      { href: '/holidays', label: 'Holidays', icon: Sun, roles: 'all' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { href: '/users', label: 'Users & roles', icon: ShieldCheck, roles: ['admin'] },
      { href: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
    ],
  },
];

export function Nav({ role, pendingLeaves, staffLinked }: { role: Role; pendingLeaves: number; staffLinked: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-5">
      {GROUPS.map((g, i) => {
        const items = g.items.filter((it) => it.roles === 'all' || it.roles.includes(role))
          // Staff attendance for teachers is their own check-in page; parents have none.
          .filter((it) => it.href !== '/staff-attendance' || role !== 'parent')
          .filter((it) => it.href !== '/staff-attendance' || staffLinked || role === 'admin' || role === 'principal');
        if (!items.length) return null;
        return (
          <div key={i}>
            {g.label && <p className="mb-1 px-2.5 text-[11.5px] font-medium text-faint">{g.label}</p>}
            <div className="flex flex-col gap-px">
              {items.map(({ href, label, icon: Icon }) => {
                const active = href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
                const badge = href === '/leaves' && pendingLeaves > 0 ? pendingLeaves : null;
                return (
                  <Link key={href} href={href} aria-current={active ? 'page' : undefined}
                    className={clsx('flex h-10 items-center gap-2.5 rounded-md px-2.5 text-[14px] transition-colors lg:h-8 lg:text-[13.5px]',
                      active ? 'bg-subtle font-medium text-ink' : 'text-muted hover:bg-subtle/70 hover:text-ink')}>
                    <Icon className="size-4" strokeWidth={1.75} />
                    <span className="flex-1">{label === 'Staff attendance' && role === 'teacher' ? 'My attendance' : label}</span>
                    {badge && <span className="num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ink px-1 text-[11px] font-medium text-white">{badge}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

