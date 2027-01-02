// The iPhone filter as Screen Time reports it, and what flust shows from it
// (docs/decisions/0057-ios-content-filter.md).

export const SCREEN_TIME_AUTHORIZATIONS = [
  'not-determined',
  'denied',
  'approved',
  'unknown',
] as const;
export type ScreenTimeAuthorization = (typeof SCREEN_TIME_AUTHORIZATIONS)[number];

// What Apple's store holds: nothing, the filter of this version, or any other, such as the names of
// an earlier version.
export const SCREEN_TIME_POLICIES = ['none', 'current', 'other'] as const;
export type ScreenTimePolicy = (typeof SCREEN_TIME_POLICIES)[number];

export type ScreenTimeState = {
  readonly authorization: ScreenTimeAuthorization;
  readonly policy: ScreenTimePolicy;
};

// The codes of the native module, Apple's first, then flust's own.
export const SCREEN_TIME_FAILURES = [
  'canceled',
  'no-passcode',
  'no-account',
  'offline',
  'restricted',
  'conflict',
  'unavailable',
  'not-authorized',
  'bad-domains',
  'not-applied',
  'not-cleared',
  'not-restored',
  'interrupted',
  'too-many',
] as const;
export type ScreenTimeFailure = (typeof SCREEN_TIME_FAILURES)[number];

// The failures to turn on that a person can tell apart, by what they can do about them.
export const SCREEN_TIME_PROBLEMS = [
  'no-passcode',
  'no-account',
  'offline',
  'restricted',
  'conflict',
  'not-authorized',
  'unavailable',
] as const;
export type ScreenTimeProblem = (typeof SCREEN_TIME_PROBLEMS)[number];

// Null for a dialog the person closed, which is a choice and not a problem.
export function screenTimeProblem(failure: ScreenTimeFailure): ScreenTimeProblem | null {
  if (failure === 'canceled') return null;
  return SCREEN_TIME_PROBLEMS.find((problem) => problem === failure) ?? 'unavailable';
}

// What the database last kept of the person's choice. Null when it keeps none, as on a new install,
// after an erase and after a restore.
export type SavedChoice = 'on' | 'off' | null;

// Whether the authorization says that flust has its access, or that it does not. Apple documents
// that it reads as not determined at each launch until it is asked for again.
export function isSettled(authorization: ScreenTimeAuthorization): boolean {
  return authorization === 'approved' || authorization === 'denied';
}

// Whether the filter should be on: the person chose so, or one is in the store that the database
// says nothing of. Not while the access reads as denied, which flust takes for an access that is
// gone, although Apple does not say what the store does after a removal in Settings
// (docs/decisions/0057-ios-content-filter.md). After a turning off that was confirmed, only an
// access that reads as approved shows that the filter is still on.
export function countsAsWanted(state: ScreenTimeState, saved: SavedChoice): boolean {
  if (saved === 'on') return true;
  if (state.policy === 'none') return false;
  return saved === 'off' ? state.authorization === 'approved' : state.authorization !== 'denied';
}

export type ScreenTimeInactiveReason = 'screen-time' | 'removed';

export type ScreenTimeView =
  // Not read yet, or read as inactive for less time than it takes to be sure.
  | { readonly state: 'checking' }
  // Screen Time does not answer.
  | { readonly state: 'unknown' }
  // `held`: turned off while the access is gone, and still in the store. It can come back. `stuck`:
  // still there with the access given, for the kept apps alone: it is on, whatever the person asked.
  | { readonly state: 'off'; readonly held?: true; readonly stuck?: true }
  | { readonly state: 'on' }
  | { readonly state: 'inactive'; readonly reason: ScreenTimeInactiveReason }
  // Wanted, and Screen Time does not say whether flust has its access. `held`: the store still has
  // the filter.
  | { readonly state: 'unconfirmed'; readonly held: boolean }
  // Turned off by a confirmed request, and Screen Time does not say enough to be sure of it.
  | { readonly state: 'unconfirmed-off' };

// `justTurnedOff`: a request was confirmed in this run, and no reading with a settled access has
// followed. An empty store may then only be one that flust cannot read.
export function screenTimeView(
  state: ScreenTimeState,
  saved: SavedChoice,
  justTurnedOff = false,
): ScreenTimeView {
  const { authorization } = state;
  const held = state.policy !== 'none';
  if (!countsAsWanted(state, saved)) {
    if (!isSettled(authorization)) {
      return { state: held || justTurnedOff ? 'unconfirmed-off' : 'off' };
    }
    return held && saved === 'off' ? { state: 'off', held } : { state: 'off' };
  }
  if (authorization === 'denied') return { state: 'inactive', reason: 'screen-time' };
  if (authorization !== 'approved') return { state: 'unconfirmed', held };
  return held ? { state: 'on' } : { state: 'inactive', reason: 'removed' };
}
