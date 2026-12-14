import { flustPrivacy } from '@/features/shared/flust-privacy';

// What the home screen shows: flust, or the neutral notebook of the discreet mode. The phone keeps
// the choice, in its launcher entries on Android and its alternate icon on iOS, never the database
// (docs/decisions/0060-discreet-mode.md).
export type Identity = 'default' | 'discreet';

type IdentityNative = {
  identity?(): Promise<unknown>;
  setIdentity?(identity: string): Promise<unknown>;
} | null;

function isIdentity(value: unknown): value is Identity {
  return value === 'default' || value === 'discreet';
}

// Null where the phone cannot tell, such as on the web: the discreet mode is then not offered.
export async function readIdentity(
  native: IdentityNative = flustPrivacy,
): Promise<Identity | null> {
  const read = native?.identity;
  if (read === undefined) return null;
  try {
    const value = await read();
    return isIdentity(value) ? value : null;
  } catch {
    return null;
  }
}

export async function applyIdentity(
  identity: Identity,
  native: IdentityNative = flustPrivacy,
): Promise<boolean> {
  const apply = native?.setIdentity;
  if (apply === undefined) return false;
  try {
    await apply(identity);
    return true;
  } catch {
    return false;
  }
}
