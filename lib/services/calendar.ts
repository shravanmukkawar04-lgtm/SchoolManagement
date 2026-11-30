import { and, asc, eq, gte, lte } from 'drizzle-orm';
import type { Tx } from '../db';
import { holidays } from '../db/schema';
import { eachDay, isoWeekday } from '../dates';
import { notFound } from '../errors';
import { holidaySchema, parse } from '../validation';
import { requireManager, type Actor } from './access';
import { getSettings } from './settings';

export type Holiday = typeof holidays.$inferSelect;

export async function listHolidays(db: Tx, from?: string, to?: string) {
  return db.select().from(holidays)
    .where(and(to ? lte(holidays.startDate, to) : undefined, from ? gte(holidays.endDate, from) : undefined))
    .orderBy(asc(holidays.startDate));
}

export async function createHoliday(db: Tx, actor: Actor, input: unknown) {
  requireManager(actor);
  const v = parse(holidaySchema, input);
  const [h] = await db.insert(holidays).values(v).returning();
  return h;
}

export async function updateHoliday(db: Tx, actor: Actor, id: number, input: unknown) {
  requireManager(actor);
  const v = parse(holidaySchema, input);
  const [h] = await db.update(holidays).set(v).where(eq(holidays.id, id)).returning();
  if (!h) throw notFound('Holiday');
  return h;
}

export async function deleteHoliday(db: Tx, actor: Actor, id: number) {
  requireManager(actor);
  await db.delete(holidays).where(eq(holidays.id, id));
}

/** A pure check: is this date a school day, given the weekly working days and the holiday list? */
export function dayInfo(date: string, workingDays: number[], hs: Pick<Holiday, 'name' | 'kind' | 'startDate' | 'endDate'>[]) {
  const hits = hs.filter((h) => h.startDate <= date && date <= h.endDate);
  const extra = hits.find((h) => h.kind === 'working_day');
  if (extra) return { working: true as const, reason: extra.name };
  const off = hits.find((h) => h.kind !== 'working_day');
  if (off) return { working: false as const, reason: off.name };
  if (!workingDays.includes(isoWeekday(date))) return { working: false as const, reason: 'Weekly off' };
  return { working: true as const, reason: null };
}

/** The calendar for a range: which days are school days and why the rest are not. */
export async function calendarFor(db: Tx, from: string, to: string) {
  const [s, hs] = await Promise.all([getSettings(db), listHolidays(db, from, to)]);
  const days = eachDay(from, to).map((date) => ({ date, ...dayInfo(date, s.workingDays, hs) }));
  return { days, workingDays: days.filter((d) => d.working).map((d) => d.date) };
}

export async function isWorkingDay(db: Tx, date: string) {
  const { days } = await calendarFor(db, date, date);
  return days[0];
}
