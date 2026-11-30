import Image from 'next/image';
import { CalendarCheck, ClipboardCheck, ShieldCheck } from 'lucide-react';

/** The product, shown as it really looks: the dashboard in a browser frame and a student's attendance calendar. */
function Showcase() {
  return (
    <section className="relative hidden overflow-hidden border-l border-line bg-[linear-gradient(160deg,#f5f8ff_0%,#f4f3ff_45%,#fdf2fa_100%)] lg:flex lg:flex-col">
      <div className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-[#d1e9ff]/70 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-10 size-[380px] rounded-full bg-[#ebe9fe]/80 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 opacity-60 [background-image:radial-gradient(#e4e7ec_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,#000,transparent_70%)]" />

      <div className="relative px-14 pt-14">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-[#d1e9ff] bg-white/70 px-3 py-1 text-[12px] font-medium text-[#175cd3] backdrop-blur">
          <span className="size-1.5 rounded-full bg-[#2e90fa]" /> School management
        </p>
        <h2 className="mt-5 max-w-md text-[34px] font-semibold leading-[1.1] tracking-tight text-ink">
          Attendance, timetable and leave — in one calm place.
        </h2>
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            [ClipboardCheck, 'Daily registers', 'bg-[#ecfdf3] text-[#067647] border-[#d1fadf]'],
            [CalendarCheck, 'Holiday calendar', 'bg-[#f4f3ff] text-[#5925dc] border-[#e9e5ff]'],
            [ShieldCheck, 'Role-based access', 'bg-[#fff1f3] text-[#c01048] border-[#ffe4e8]'],
          ].map(([Icon, label, cls]) => {
            const I = Icon as typeof ClipboardCheck;
            return <span key={label as string} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-medium ${cls}`}><I className="size-3.5" />{label as string}</span>;
          })}
        </div>
      </div>

      <div className="relative mt-12 flex-1">
        {/* Browser frame with the dashboard */}
        <div className="absolute left-14 top-0 w-[760px] overflow-hidden rounded-xl border border-white/80 bg-white shadow-[0_30px_80px_-20px_rgba(16,24,40,0.25)] ring-1 ring-black/5">
          <div className="flex h-8 items-center gap-1.5 border-b border-line bg-[#fafafa] px-3">
            <span className="size-2.5 rounded-full bg-[#fda29b]" /><span className="size-2.5 rounded-full bg-[#fec84b]" /><span className="size-2.5 rounded-full bg-[#6ce9a6]" />
            <span className="ml-3 h-4 w-56 rounded bg-[#f2f4f7]" />
          </div>
          <Image src="/showcase/dashboard.jpg" alt="Dashboard with attendance stats and a four-week attendance chart" width={2560} height={1600} priority className="h-auto w-full" />
        </div>
        {/* Floating attendance calendar */}
        <div className="absolute bottom-10 left-6 w-[330px] overflow-hidden rounded-xl border border-white bg-white shadow-[0_24px_60px_-12px_rgba(16,24,40,0.3)] ring-1 ring-black/5">
          <Image src="/showcase/calendar.jpg" alt="A student's monthly attendance calendar" width={1286} height={1376} className="h-auto w-full" />
        </div>
      </div>
    </section>
  );
}

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(440px,1fr)_1.35fr]">
      <div className="relative flex min-h-screen flex-col px-6 py-10 sm:px-12">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="" className="size-7" />
          <span className="text-[15px] font-semibold tracking-tight text-ink">Campus</span>
        </div>
        <div className="mx-auto flex w-full max-w-[360px] flex-1 flex-col justify-center py-12">
          <h1 className="text-[28px] font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-[14px] text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-8 text-[13px] text-muted">{footer}</p>}
        </div>
        <p className="text-[12px] text-faint">Students · Staff · Attendance · Timetable · Leave</p>
      </div>
      <Showcase />
    </main>
  );
}
