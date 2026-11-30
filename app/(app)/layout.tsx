import Link from 'next/link';
import { LogOut } from 'lucide-react';
import { actorOf, requireUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { getSettings } from '@/lib/services/settings';
import { pendingLeaveCount } from '@/lib/services/leaves';
import { ROLE_LABEL } from '@/lib/services/access';
import { logoutAction } from '@/app/actions';
import { Nav } from '@/components/shell/Nav';
import { MobileNav } from '@/components/shell/MobileNav';
import { Avatar } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const db = await getDb();
  const [s, pending] = await Promise.all([getSettings(db), pendingLeaveCount(db, actorOf(user))]);

  const sidebar = (
    <>
      <Link href="/" className="mb-6 flex items-center gap-2.5 px-2.5 pt-1">
        <img src="/icon.svg" alt="" className="size-6" />
        <span className="truncate text-[14px] font-semibold tracking-tight text-ink">{s.schoolName}</span>
      </Link>
      <div className="flex-1 overflow-y-auto"><Nav role={user.role} pendingLeaves={pending} staffLinked={!!user.staffId} /></div>
      <div className="mt-4 border-t border-line pt-3">
        <Link href="/account" className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-subtle">
          <Avatar name={user.name} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium text-ink">{user.name}</span>
            <span className="block text-[11.5px] text-muted">{ROLE_LABEL[user.role]}</span>
          </span>
        </Link>
        <form action={logoutAction}>
          <button className="mt-1 flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] text-muted transition-colors hover:bg-subtle hover:text-ink">
            <LogOut className="size-4" strokeWidth={1.75} /> Sign out
          </button>
        </form>
      </div>
    </>
  );

  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-line bg-white p-3 lg:flex">{sidebar}</aside>
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-white/80 px-4 backdrop-blur-md [box-sizing:content-box] [padding-top:env(safe-area-inset-top)] lg:hidden">
        <MobileNav><div className="flex h-full flex-col">{sidebar}</div></MobileNav>
        <span className="truncate text-[14px] font-semibold text-ink">{s.schoolName}</span>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 pb-10 pt-6 sm:px-8 sm:py-8 lg:py-10">{children}</main>
    </div>
  );
}
