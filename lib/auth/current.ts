import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getDb } from '../db';
import { getUser, type PublicUser } from '../services/users';
import { isManager, type Actor } from '../services/access';
import { readSession, SESSION_COOKIE, SESSION_DAYS, signSession } from './session';

/** The signed-in user, or null. A deactivated user or a revoked session counts as signed out. */
export async function currentUser(): Promise<PublicUser | null> {
  const jar = await cookies();
  const claims = await readSession(jar.get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const u = await getUser(await getDb(), claims.uid);
  if (!u || !u.active || u.sessionVersion !== claims.sv) return null;
  return u;
}

export async function requireUser(): Promise<PublicUser> {
  const u = await currentUser();
  if (!u) redirect('/login');
  return u;
}

/** Pages only for admin and principal. */
export async function requireManagerPage(): Promise<PublicUser> {
  const u = await requireUser();
  if (!isManager(actorOf(u))) redirect('/');
  return u;
}

export async function requireAdminPage(): Promise<PublicUser> {
  const u = await requireUser();
  if (u.role !== 'admin') redirect('/');
  return u;
}

export const actorOf = (u: PublicUser): Actor => ({ id: u.id, role: u.role, staffId: u.staffId });

export async function startSession(u: PublicUser) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession({ uid: u.id, sv: u.sessionVersion }), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
