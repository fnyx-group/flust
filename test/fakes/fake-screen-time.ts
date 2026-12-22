import type { NativeScreenTime } from '@/data/screen-time-bridge';
import type { ScreenTimeFailure, ScreenTimeState } from '@/domain/screen-time';

// The iPhone's side of the filter: the access the person gives and Apple's store, which outlive
// flust, behind the functions of modules/flust-filter/ios. It does what the Swift module does and
// what Apple documents. What Apple does not document is marked below: a test that relies on it
// covers a possibility, not a fact, and docs/development/manual-checklist.md checks it on a real
// iPhone.
//
// Documented (docs/decisions/0057-ios-content-filter.md):
// - the status starts at not determined in each run, and a request that succeeds sets it,
// - the request shows no dialog to a person who has already given the access,
// - closing the dialog fails with 'canceled'.

type Name = keyof NativeScreenTime;

// Not documented: when a status that Settings changed shows in flust.
type Seen = { seen: 'at-once' | 'next-launch' };

export type FakePhone = {
  // What the person gave flust, as Settings shows it.
  access: 'never' | 'given' | 'removed';
  // What flust reads of it in this run.
  authorization: ScreenTimeState['authorization'];
  // What the store holds, whether flust can read it or not.
  policy: ScreenTimeState['policy'];
  // What the person does in the system's dialog. A refusal that resolves to 'denied' instead of
  // failing is not documented.
  answers: 'allow' | 'close' | 'refuse';
  // How many times the dialog showed.
  dialogs: number;
  // Not documented: what flust can still do with the store while its access is not given, or does
  // not read as given. `writes` is the case of an access removed that still reads as approved: does
  // the store take the filter? A test says when it differs from what is set below.
  withoutAccess: { reads: boolean; clears: boolean; writes: boolean };
  // Not documented: a status that settles only this long after the person's answer.
  requestSettlesAfter: number;
  // A function named here fails with this code, or never answers.
  broken: Partial<Record<Name, ScreenTimeFailure | 'never' | null>>;
  // A function named here answers after this long.
  late: Partial<Record<Name, number>>;
  // A function named here answers only once this settles, such as a dialog still open.
  held: Partial<Record<Name, Promise<void>>>;
  calls: Name[];
  removeAccess(options: Seen): void;
  giveAccess(options: Seen): void;
  // Another run of flust, with its own module: the calls of the one before never answer. Whether
  // the status settles without a request, and how long after the first call, is not documented.
  relaunch(options: { settlesAfter: number | 'never' }): NativeScreenTime;
};

export function screenTimeError(code: string) {
  return Object.assign(new Error('The Screen Time filter failed'), { code });
}

// A function of the phone that answers only once `release` is called.
export function hold(phone: FakePhone, name: Name) {
  let release: () => void = () => undefined;
  phone.held[name] = new Promise<void>((resolve) => {
    release = resolve;
  });
  return () => {
    delete phone.held[name];
    release();
  };
}

function accessOf({ authorization, policy }: Partial<ScreenTimeState>): FakePhone['access'] {
  if (authorization === 'approved') return 'given';
  if (authorization === 'denied') return 'removed';
  // Only a phone that gave the access can hold a policy.
  return policy === undefined || policy === 'none' ? 'never' : 'given';
}

export function createFakeScreenTime(state: Partial<ScreenTimeState> = {}) {
  let run = 0;
  let settling: ReturnType<typeof setTimeout> | undefined;
  let settlesAfter: number | null = null;

  const phone: FakePhone = {
    access: accessOf(state),
    authorization: state.authorization ?? 'not-determined',
    policy: state.policy ?? 'none',
    answers: 'allow',
    dialogs: 0,
    withoutAccess: { reads: true, clears: true, writes: false },
    requestSettlesAfter: 0,
    broken: {},
    late: {},
    held: {},
    calls: [],
    removeAccess: ({ seen }) => change('removed', seen),
    giveAccess: ({ seen }) => change('given', seen),
    relaunch(options) {
      clearTimeout(settling);
      phone.authorization = 'not-determined';
      settlesAfter = options.settlesAfter === 'never' ? null : options.settlesAfter;
      return launch();
    },
  };

  function settle() {
    clearTimeout(settling);
    settlesAfter = null;
    if (phone.access === 'given') phone.authorization = 'approved';
    if (phone.access === 'removed') phone.authorization = 'denied';
  }

  function change(access: 'given' | 'removed', seen: Seen['seen']) {
    phone.access = access;
    if (seen === 'at-once') settle();
  }

  const open = () => phone.access === 'given' && phone.authorization === 'approved';
  const held = () => (open() || phone.withoutAccess.reads ? phone.policy : 'none');

  function launch(): NativeScreenTime {
    run += 1;
    const mine = run;

    async function answer<T>(name: Name, task: () => T): Promise<T> {
      phone.calls.push(name);
      if (settlesAfter !== null) settling = setTimeout(settle, settlesAfter);
      settlesAfter = null;
      await phone.held[name];
      const wait = phone.late[name];
      if (wait !== undefined) await new Promise((resolve) => setTimeout(resolve, wait));
      const broken = phone.broken[name] ?? null;
      if (broken === 'never' || mine !== run) return new Promise<T>(() => undefined);
      if (broken !== null) throw screenTimeError(broken);
      return task();
    }

    return {
      getState: () =>
        answer('getState', () => ({ authorization: phone.authorization, policy: held() })),
      requestAuthorization: () =>
        answer('requestAuthorization', () => {
          if (phone.access !== 'given') {
            phone.dialogs += 1;
            if (phone.answers === 'close') throw screenTimeError('canceled');
            phone.access = phone.answers === 'allow' ? 'given' : 'removed';
          }
          if (phone.requestSettlesAfter === 0) settle();
          else if (phone.authorization !== 'approved') {
            clearTimeout(settling);
            settling = setTimeout(settle, phone.requestSettlesAfter);
          }
          return phone.authorization;
        }),
      turnOn: () =>
        answer('turnOn', () => {
          if (phone.authorization !== 'approved') throw screenTimeError('not-authorized');
          // The store takes nothing and reports no error, so the module reads it again.
          if (!open() && !phone.withoutAccess.writes) throw screenTimeError('not-applied');
          phone.policy = 'current';
        }),
      turnOff: () =>
        answer('turnOff', () => {
          if (open() || phone.withoutAccess.clears) phone.policy = 'none';
          // As far as the module can read.
          if (held() !== 'none') throw screenTimeError('not-cleared');
        }),
    };
  }

  return { phone, native: launch() };
}
