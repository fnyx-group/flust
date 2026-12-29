import type { VoidedRepository } from '@/data/blocks-repository';
import type { BlocksState, PickerWords, ScreenTimeBridge } from '@/data/screen-time-bridge';
import type { WantedRepository } from '@/data/screen-time-settings';
import {
  blocksView,
  areSame,
  common,
  covers,
  EVERYTHING,
  isNothing,
  isTooMany,
  NOTHING,
  union,
  wantedItems,
  without,
  type BlockedItems,
  type BlocksView,
  type Removal,
  type UnblockRequest,
} from '@/domain/app-blocks';
import {
  screenTimeProblem,
  type ScreenTimeFailure,
  type ScreenTimeProblem,
} from '@/domain/screen-time';
import type { FilterProgress, WeakenOutcome } from '@/features/filter/app-filter';
import {
  createScreenTimeKeeper,
  type ScreenTimeKeeperDeps,
  type SystemScreen,
} from '@/features/filter/screen-time-keeper';

type AppBlocksDeps = Pick<ScreenTimeKeeperDeps, 'onChange' | 'onProgress'> & {
  bridge: Pick<ScreenTimeBridge, 'blocks'>;
  repository: WantedRepository & VoidedRepository;
};

export type BlocksStatus = {
  readonly view: BlocksView;
  // What Apple's store held when the view was read.
  readonly held: BlockedItems;
};

// What was new in the choice is not blocked. 'too-many': more than Apple takes by itself.
// 'too-many-swapped': only with what is still blocked, and what was taken out of the choice waits.
export type ChooseProblem = ScreenTimeProblem | 'too-many' | 'too-many-swapped';

export type ChooseOutcome =
  // `held` is what was blocked before: what is no longer in `chosen` still is, and takes the wait.
  // `full`: with it, what is new would go over the limit of Apple, so nothing was added.
  | { readonly chosen: BlockedItems; readonly held: BlockedItems; readonly full: boolean }
  | { readonly problem: ChooseProblem }
  // Ended as it was opened, cancelled, or closed by the lock.
  | null;

// 'changed': Apple's store no longer holds these values, so nothing was unblocked.
export type UnblockOutcome = WeakenOutcome | 'changed';

export type ChooseOptions = {
  readonly systemScreen: SystemScreen;
  // Runs the picker, which shows inside flust: nothing opens over the lock, which closes it.
  readonly dialog: <T>(open: () => Promise<T>) => Promise<T | 'locked'>;
  readonly words: PickerWords;
  // The picker opens without what the person already asked to unblock.
  readonly pending: () => Promise<UnblockRequest | null>;
  // Runs before anything new is blocked, which is given up when it gives false.
  readonly beforeAdding: (added: BlockedItems) => Promise<boolean>;
};

// The apps, categories and sites that the person blocks on an iPhone
// (docs/decisions/0071-block-apps-on-iphone.md), over the rules of screen-time-keeper.ts.
export type AppBlocks = {
  status(): BlocksStatus;
  progress(): FilterProgress;
  check(): void;
  checkAgain(): void;
  start(): () => void;
  // Asks for the access unless flust has it, shows Apple's picker and blocks at once what is new in
  // the choice. It never unblocks anything.
  choose(options: ChooseOptions): Promise<ChooseOutcome>;
  // Takes back a wish that waits for Apple's dialog. False when it is too late.
  withdraw(): boolean;
  // Unblocks what `confirmed` gives and nothing else, or nothing when it gives null. It is asked in
  // the turn of the change, so that nothing is added in between. 'off' only once it is known.
  unblock(confirmed: () => Promise<Removal | null>): Promise<UnblockOutcome>;
  // Asks for the access, then reads again. It blocks nothing, and only empties the store after a
  // confirmed request to unblock everything that flust could not confirm.
  checkAccess(systemScreen: SystemScreen): Promise<ScreenTimeProblem | null>;
  // Nothing should be blocked any more, when Apple's store holds nothing: it needs no wait, since it
  // touches nothing of Apple's. What the store turns out to hold counts again.
  forget(): Promise<void>;
};

export function createAppBlocks(deps: AppBlocksDeps): AppBlocks {
  const { repository } = deps;
  const { blocks } = deps.bridge;
  let last: BlocksState | null = null;
  // What was chosen since the access was seen to be removed, or null when it was not.
  let since: BlockedItems | null = null;
  // The person is choosing, or checking the access: a single reading then says that it is gone.
  let acting = false;
  let shown: BlocksStatus = { view: { state: 'checking' }, held: NOTHING };

  async function read(): Promise<BlocksState | null> {
    last = await blocks.read();
    return last;
  }

  // Apple voids all that was chosen so far once the access is removed.
  async function lose() {
    if (keeper.stopped() || (since !== null && isNothing(since))) return;
    since = NOTHING;
    await repository.saveVoided(NOTHING);
  }

  const keeper = createScreenTimeKeeper({
    ...deps,
    repository,
    async read() {
      const state = await read();
      if (state === null || keeper.stopped()) return null;
      const stored = await repository.loadVoided();
      if (stored.ok) since = stored.value;
      const { authorization, items } = state;
      if (authorization === 'denied' && acting) await lose();
      // Nothing is left of what was chosen before.
      const over = authorization === 'approved' && since !== null && covers(since, items);
      if (over && !keeper.stopped() && (await repository.clearVoided()).ok) since = null;
      return { authorization, policy: isNothing(items) ? 'none' : 'current' };
    },
    clear: () => blocks.clear(),
    request: () => blocks.request(),
    onChange() {
      const view = keeper.view();
      const held = last?.items ?? NOTHING;
      // Off too: after a restore or an erase, what Apple still holds counts again with the access.
      const settled = view.state === 'inactive' || view.state === 'off';
      if (settled && last?.authorization === 'denied') void lose();
      shown = { view: blocksView(view, since, held), held };
      deps.onChange();
    },
  });

  const act = <T>(task: () => Promise<T>): Promise<T> =>
    keeper.alone(async () => {
      acting = true;
      try {
        return await task();
      } finally {
        acting = false;
      }
    });

  async function gainAccess(
    systemScreen: SystemScreen,
  ): Promise<ScreenTimeFailure | 'ended' | 'no-answer' | null> {
    const access = await keeper.gainAccess(systemScreen, { unlessApproved: true });
    if (typeof access === 'string') return access;
    if (access.failure === 'not-authorized') await lose();
    return access.failure;
  }

  // Null when the additions hold, whatever the call answered: it may only have been late.
  async function add(chosen: BlockedItems): Promise<ScreenTimeFailure | null> {
    if (!(await keeper.forgetTurningOff())) return 'unavailable';
    // Held already, but void: reading them back proves nothing.
    const voided =
      since !== null && !isNothing(common(without(last?.items ?? NOTHING, since), chosen));
    const added = await blocks.add(chosen);
    // At once: flust closed before the next reading must find them wanted.
    if (added.ok) await saveChosen(chosen);
    await keeper.lookAndShow();
    if (added.ok) return null;
    if (added.error === 'not-authorized') await lose();
    if (voided || last === null || !covers(last.items, chosen)) return added.error;
    await saveChosen(chosen);
    await keeper.lookAndShow();
    return null;
  }

  async function saveChosen(chosen: BlockedItems) {
    if (keeper.stopped()) return;
    await repository.saveWanted(true);
    if (since === null || keeper.stopped()) return;
    since = union(since, chosen);
    await repository.saveVoided(since);
  }

  async function turnOff(): Promise<UnblockOutcome> {
    const after = await keeper.turnOff();
    if (after === null) return 'unknown';
    if (after.state === 'on') return 'kept';
    return after.state === 'off' ? 'off' : 'unknown';
  }

  return {
    status: () => shown,
    progress: keeper.progress,
    check: keeper.check,
    checkAgain: keeper.checkAgain,
    start: keeper.start,
    withdraw: keeper.withdraw,
    async choose({ systemScreen, dialog, words, pending, beforeAdding }) {
      if (keeper.progress() !== 'idle') return null;
      return act(async (): Promise<ChooseOutcome> => {
        const refused = await gainAccess(systemScreen);
        if (refused === 'ended') return null;
        if (refused === 'no-answer') return { problem: 'unavailable' };
        if (refused !== null) return failed(refused);
        const before = await read();
        if (before === null) return { problem: 'unavailable' };
        const held = before.items;
        const wanted = wantedItems(held, await pending());
        // Voided values would come back from the picker as if they had just been chosen.
        const start = since === null ? wanted : common(wanted, since);
        const picked = await dialog(() => blocks.pick(start, words));
        if (keeper.stopped()) return null;
        if (picked !== 'locked' && !picked.ok) return failed(picked.error);
        const chosen = picked === 'locked' ? null : picked.value;
        // Ended as it was opened, it asks for nothing, also when it could not show what is blocked.
        if (chosen === null || areSame(chosen, start)) {
          await keeper.lookAndShow();
          return null;
        }
        if (isTooMany(chosen)) return { problem: 'too-many' };
        if (isTooMany(union(held, chosen))) return { chosen, held, full: true };
        if (!isNothing(chosen)) {
          // What is void does not block: chosen again, it is new.
          const added = without(chosen, since === null ? held : common(held, since));
          if (!isNothing(added) && !(await beforeAdding(added))) return { problem: 'unavailable' };
          const failure = await add(chosen);
          if (keeper.stopped()) return null;
          if (failure !== null) return failed(failure);
        }
        return { chosen, held, full: false };
      });
    },
    async unblock(confirmed) {
      return keeper.inTurn(async (): Promise<UnblockOutcome> => {
        const removal = await confirmed();
        if (removal === null) return 'kept';
        if (removal === EVERYTHING) return turnOff();
        const before = keeper.stopped() ? null : await read();
        if (before === null || keeper.stopped()) return 'unknown';
        const unread = isNothing(before.items);
        if (!unread) {
          if (!covers(before.items, removal)) {
            await keeper.lookAndShow();
            return 'changed';
          }
          if (covers(removal, before.items)) return turnOff();
          await blocks.remove(removal);
        }
        await keeper.lookAndShow();
        if (last === null || keeper.stopped()) return 'unknown';
        // A store that reads as empty may be one that flust cannot read.
        if (isNothing(last.items)) return last.authorization === 'approved' ? 'off' : 'unknown';
        if (unread) return 'unknown';
        return isNothing(common(last.items, removal)) ? 'off' : 'kept';
      });
    },
    async checkAccess(systemScreen) {
      if (keeper.view().state === 'unconfirmed-off') return keeper.finishTurningOff(systemScreen);
      if (keeper.progress() !== 'idle') return null;
      return act(async () => {
        const refused = await gainAccess(systemScreen);
        if (refused === 'ended' || refused === 'no-answer') return null;
        await keeper.lookAndShow();
        const problem = refused === null ? null : screenTimeProblem(refused);
        // The state says these.
        return problem === 'unavailable' || problem === 'not-authorized' ? null : problem;
      });
    },
    async forget() {
      await keeper.inTurn(async () => {
        const state = keeper.stopped() ? null : await read();
        if (state === null || keeper.stopped()) return;
        // Not saved as turned off, which only a confirmed request does: were the store only out of
        // reach, "Check access" would then empty it with no wait.
        if (isNothing(state.items)) await repository.clearWanted();
        await keeper.lookAndShow();
      });
    },
  };
}

function failed(failure: ScreenTimeFailure): ChooseOutcome {
  if (failure === 'too-many') return { problem: failure };
  const problem = screenTimeProblem(failure);
  return problem === null ? null : { problem };
}
