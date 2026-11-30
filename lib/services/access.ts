import type { Role } from '../db/schema';
import { forbidden } from '../errors';

/** Who is doing something. `staffId` links a principal/teacher to their staff record. */
export type Actor = { id: number; role: Role; staffId: number | null };

/** Admin and principal run the school; admin also manages logins and settings. */
export const isManager = (a: Actor) => a.role === 'admin' || a.role === 'principal';
export const isAdmin = (a: Actor) => a.role === 'admin';

export function requireManager(a: Actor) {
  if (!isManager(a)) throw forbidden();
}

export function requireAdmin(a: Actor) {
  if (!isAdmin(a)) throw forbidden();
}

export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', principal: 'Principal', teacher: 'Teacher', parent: 'Parent' };
