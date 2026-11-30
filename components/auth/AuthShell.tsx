export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-white px-5 py-12">
      <div className="pointer-events-none absolute inset-0 [background-image:linear-gradient(#f0f0f0_1px,transparent_1px),linear-gradient(90deg,#f0f0f0_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(60%_50%_at_50%_40%,#000,transparent)]" />
      <div className="relative w-full max-w-[380px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <img src="/icon.svg" alt="" className="mb-6 size-10" />
          <h1 className="text-[24px] font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-[14px] text-muted">{subtitle}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">{children}</div>
        {footer && <div className="mt-6 text-center text-[13px] text-muted">{footer}</div>}
      </div>
    </main>
  );
}
