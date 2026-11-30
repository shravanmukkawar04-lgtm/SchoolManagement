import { NextResponse, type NextRequest } from 'next/server';
import { actorOf, currentUser } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { todayIST } from '@/lib/dates';
import { getSettings } from '@/lib/services/settings';
import { resolveReport, runReport, toCsv, toCsvRows } from '@/lib/reports/query';

/** CSV download of the report shown on /reports, with the same filters. */
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user || user.role === 'parent') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = await getDb();
  const s = await getSettings(db);
  const r = await resolveReport(db, actorOf(user), Object.fromEntries(req.nextUrl.searchParams), todayIST(), s.minAttendancePct);
  const out = await runReport(db, r);
  const name = r.tab === 'daily' ? `attendance-${r.date}` : `${r.tab}-attendance-${r.from}-to-${r.to}`;
  return new NextResponse('﻿' + toCsv(toCsvRows(out)), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.csv"` },
  });
}
