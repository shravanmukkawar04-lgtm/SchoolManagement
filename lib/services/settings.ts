import { eq } from 'drizzle-orm';
import type { Tx } from '../db';
import { settings } from '../db/schema';
import { parse, settingsSchema } from '../validation';
import { requireAdmin, type Actor } from './access';

export type Settings = typeof settings.$inferSelect;

export async function getSettings(db: Tx): Promise<Settings> {
  const [s] = await db.select().from(settings).where(eq(settings.id, 1));
  if (s) return s;
  const [created] = await db.insert(settings).values({ id: 1 }).onConflictDoNothing().returning();
  return created ?? (await db.select().from(settings).where(eq(settings.id, 1)))[0];
}

export async function updateSettings(db: Tx, actor: Actor, input: unknown) {
  requireAdmin(actor);
  const v = parse(settingsSchema, input);
  await getSettings(db);
  const [s] = await db.update(settings).set({ ...v, workingDays: [...new Set(v.workingDays)].sort() }).where(eq(settings.id, 1)).returning();
  return s;
}
