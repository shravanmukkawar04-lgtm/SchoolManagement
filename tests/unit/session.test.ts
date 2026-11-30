import { describe, expect, it } from 'vitest';
import { readSession, signSession } from '@/lib/auth/session';

describe('session token', () => {
  it('round-trips and rejects tampering', async () => {
    const t = await signSession({ uid: 7, sv: 2 });
    expect(await readSession(t)).toEqual({ uid: 7, sv: 2 });
    expect(await readSession(t.slice(0, -2) + 'xx')).toBeNull();
    expect(await readSession(undefined)).toBeNull();
  });
});
