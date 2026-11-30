import bcrypt from 'bcryptjs';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { staff, users, type Role } from '../db/schema';
import { AppError, notFound } from '../errors';
import { parse, passwordSchema, userSchema, userUpdateSchema } from '../validation';
import { requireAdmin, type Actor } from './access';

export type PublicUser = { id: number; name: string; email: string; role: Role; active: boolean; sessionVersion: number; staffId: number | null };

type Row = typeof users.$inferSelect;
const pub = (u: Row, staffId: number | null = null): PublicUser =>
  ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, sessionVersion: u.sessionVersion, staffId });

/** Used when the email is unknown, so a wrong email takes as long as a wrong password. */
let dummyHash: string | undefined;
const DUMMY_HASH = () => (dummyHash ??= bcrypt.hashSync('not-a-real-password', 10));

export const hashPassword = (p: string) => bcrypt.hash(p, 10);

async function emailTaken(db: Tx, email: string, exceptId?: number) {
  const [r] = await db.select({ id: users.id }).from(users)
    .where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, exceptId ? ne(users.id, exceptId) : undefined));
  return !!r;
}

export async function countUsers(db: Tx) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  return Number(n);
}

/** The first account, always an admin. Only allowed while there are no users at all. */
export async function createFirstAdmin(db: Tx, input: unknown) {
  const v = parse(userSchema, input);
  if ((await countUsers(db)) > 0) throw new AppError('An admin account already exists');
  const [u] = await db.insert(users).values({ name: v.name, email: v.email, passwordHash: await hashPassword(v.password), role: 'admin' }).returning();
  return pub(u);
}

/** Creates a login. A principal/teacher can be linked to their staff record right away. */
export async function createUser(db: Tx, actor: Actor, input: unknown, staffId?: number | null) {
  requireAdmin(actor);
  const v = parse(userSchema, input);
  if (!v.role) throw new AppError('Choose a role', { role: 'Choose a role' });
  if (await emailTaken(db, v.email)) throw new AppError('This email is already used', { email: 'This email is already used' });
  return db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ name: v.name, email: v.email, passwordHash: await hashPassword(v.password), role: v.role! }).returning();
    if (staffId) await linkStaff(tx, u.id, staffId, v.role!);
    return pub(u, staffId ?? null);
  });
}

async function linkStaff(db: Tx, userId: number, staffId: number, role: Role) {
  if (role === 'parent') throw new AppError('A parent login cannot be linked to a staff member', { staffId: 'Parents are not staff' });
  const [s] = await db.select().from(staff).where(eq(staff.id, staffId));
  if (!s) throw notFound('Staff member');
  if (s.userId && s.userId !== userId) throw new AppError('This staff member already has a login', { staffId: 'Already has a login' });
  await db.update(staff).set({ userId: null }).where(eq(staff.userId, userId));
  await db.update(staff).set({ userId }).where(eq(staff.id, staffId));
}

export async function updateUser(db: Tx, actor: Actor, userId: number, input: unknown, staffId?: number | null) {
  requireAdmin(actor);
  const v = parse(userUpdateSchema, input);
  if (userId === actor.id && v.role !== 'admin') throw new AppError('You cannot remove your own admin role', { role: 'You cannot change your own role' });
  if (await emailTaken(db, v.email, userId)) throw new AppError('This email is already used', { email: 'This email is already used' });
  return db.transaction(async (tx) => {
    const [u] = await tx.update(users).set({ name: v.name, email: v.email, role: v.role }).where(eq(users.id, userId)).returning();
    if (!u) throw notFound('User');
    if (staffId) await linkStaff(tx, userId, staffId, v.role);
    else await tx.update(staff).set({ userId: null }).where(eq(staff.userId, userId));
    return pub(u, staffId ?? null);
  });
}

export async function setUserActive(db: Tx, actor: Actor, userId: number, active: boolean) {
  requireAdmin(actor);
  if (userId === actor.id) throw new AppError('You cannot deactivate your own account');
  const [u] = await db.update(users)
    .set({ active, ...(active ? {} : { sessionVersion: sql`${users.sessionVersion} + 1` }) })
    .where(eq(users.id, userId)).returning();
  if (!u) throw notFound('User');
  return pub(u);
}

/** An admin can reset anyone's password; others only their own. Signs the user out everywhere. */
export async function resetPassword(db: Tx, actor: Actor, userId: number, input: unknown) {
  if (actor.role !== 'admin' && actor.id !== userId) throw new AppError('You do not have permission to do this', {}, 403);
  const v = parse(passwordSchema, input);
  const [u] = await db.update(users)
    .set({ passwordHash: await hashPassword(v.password), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId)).returning();
  if (!u) throw notFound('User');
  return pub(u);
}

export async function listUsers(db: Tx) {
  const rows = await db.select({ u: users, staffId: staff.id, staffName: staff.name }).from(users)
    .leftJoin(staff, eq(staff.userId, users.id)).orderBy(asc(users.role), asc(users.name));
  return rows.map((r) => ({ ...pub(r.u, r.staffId), staffName: r.staffName, createdAt: r.u.createdAt }));
}

export async function listParents(db: Tx) {
  return db.select({ id: users.id, name: users.name, email: users.email }).from(users)
    .where(and(eq(users.role, 'parent'), eq(users.active, true))).orderBy(asc(users.name));
}

export async function getUser(db: Tx, id: number): Promise<PublicUser | null> {
  const [r] = await db.select({ u: users, staffId: staff.id }).from(users).leftJoin(staff, eq(staff.userId, users.id)).where(eq(users.id, id));
  return r ? pub(r.u, r.staffId) : null;
}

/** Checks a login. Returns the user, or null for a wrong email/password or a deactivated account. */
export async function authenticate(db: Tx, email: string, password: string): Promise<PublicUser | null> {
  const [r] = await db.select({ u: users, staffId: staff.id }).from(users).leftJoin(staff, eq(staff.userId, users.id))
    .where(sql`lower(${users.email}) = ${String(email).trim().toLowerCase()}`);
  const ok = await bcrypt.compare(String(password), r?.u.passwordHash ?? DUMMY_HASH());
  if (!r || !ok || !r.u.active) return null;
  return pub(r.u, r.staffId);
}
