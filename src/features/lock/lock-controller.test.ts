import { MS_PER_MINUTE } from '@/domain/time';
import type { AppActivity } from '@/features/clock/minute-clock';
import {
  createLockController,
  SYSTEM_SCREEN_GRACE_MS,
  type LockControllerDeps,
} from '@/features/lock/lock-controller';

function setUp(settings = { enabled: true, delay: MS_PER_MINUTE }, locked = false) {
  let wall = Date.UTC(2026, 2, 2, 9);
  let mono = 1_000;
  let broken: (() => number) | null = null;
  let listener: ((activity: AppActivity) => void) | null = null;
  const deps: LockControllerDeps = {
    now: () => wall,
    monotonicNow: () => (broken === null ? mono : broken()),
    watchActivity: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
  };
  const waiting = new Set<() => void>();
  const closeSheets = jest.fn();
  const controller = createLockController(
    { settings, locked },
    deps,
    (callback) => {
      waiting.add(callback);
      return () => waiting.delete(callback);
    },
    closeSheets,
  );
  const stop = controller.start();
  return {
    controller,
    stop,
    // The clock answers this until it is mended with null.
    breakClock: (answer: (() => number) | null) => {
      broken = answer;
    },
    leave: () => listener?.('background'),
    back: () => listener?.('foreground'),
    pass: (ms: number, wallMs = ms) => {
      mono += ms;
      wall += wallMs;
    },
    // Flust has been in front long enough for the system to have answered.
    giveUp: () => {
      for (const callback of waiting) callback();
      waiting.clear();
    },
    waiting,
    closeSheets,
  };
}

describe('lock controller', () => {
  it('starts locked when the lock is on, and unlocked when it is off', () => {
    expect(setUp(undefined, true).controller.status()).toBe('locked');
    expect(setUp({ enabled: false, delay: 0 }, true).controller.status()).toBe('unlocked');
  });

  it('covers the app as soon as it leaves, and uncovers it within the delay', () => {
    const { controller, leave, back, pass } = setUp();
    leave();
    expect(controller.status()).toBe('covered');
    pass(MS_PER_MINUTE - 1);
    back();
    expect(controller.status()).toBe('unlocked');
  });

  it('locks once the app was away for the delay', () => {
    const { controller, leave, back, pass } = setUp();
    leave();
    pass(MS_PER_MINUTE);
    back();
    expect(controller.status()).toBe('locked');
  });

  it('counts the wall clock when the monotonic one stopped during sleep', () => {
    const { controller, leave, back, pass } = setUp();
    leave();
    pass(0, 10 * MS_PER_MINUTE);
    back();
    expect(controller.status()).toBe('locked');
  });

  it('is not fooled by the wall clock moved back', () => {
    const { controller, leave, back, pass } = setUp();
    leave();
    pass(2 * MS_PER_MINUTE, -MS_PER_MINUTE * 60);
    back();
    expect(controller.status()).toBe('locked');
  });

  it('does not cover or lock for a system screen it opened itself', async () => {
    const { controller, leave, back, pass } = setUp({ enabled: true, delay: 0 });
    await controller.withSystemScreen(async () => {
      leave();
      expect(controller.status()).toBe('unlocked');
      pass(SYSTEM_SCREEN_GRACE_MS - 1);
      back();
    });
    expect(controller.status()).toBe('unlocked');
  });

  it('locks after a system screen kept open past its grace', async () => {
    const { controller, leave, back, pass } = setUp({ enabled: true, delay: 0 });
    await controller.withSystemScreen(async () => {
      leave();
      pass(SYSTEM_SCREEN_GRACE_MS);
      back();
    });
    expect(controller.status()).toBe('locked');
  });

  describe('with a system screen that never answers', () => {
    const never = () => new Promise<never>(() => undefined);

    it('covers the app and keeps the chosen delay once it is given up', () => {
      const { controller, leave, back, pass, giveUp } = setUp({ enabled: true, delay: 0 });
      void controller.withSystemScreen(never);
      giveUp();
      leave();
      expect(controller.status()).toBe('covered');
      pass(1);
      back();
      expect(controller.status()).toBe('locked');
    });

    it('keeps the grace until then', () => {
      const { controller, leave, back, pass } = setUp({ enabled: true, delay: 0 });
      void controller.withSystemScreen(never);
      leave();
      pass(SYSTEM_SCREEN_GRACE_MS - 1);
      back();
      expect(controller.status()).toBe('unlocked');
    });

    it('does not take the grace from another one when the answer comes late', async () => {
      const { controller, leave, giveUp } = setUp({ enabled: true, delay: 0 });
      let answer: () => void = () => undefined;
      const late = controller.withSystemScreen(
        () => new Promise<void>((resolve) => (answer = resolve)),
      );
      giveUp();
      void controller.withSystemScreen(never);
      answer();
      await late;
      leave();
      expect(controller.status()).toBe('unlocked');
      giveUp();
      leave();
      expect(controller.status()).toBe('covered');
    });

    it('stops waiting once it answers or fails', async () => {
      const { controller, leave, waiting } = setUp({ enabled: true, delay: 0 });
      await controller.withSystemScreen(async () => undefined);
      await expect(
        controller.withSystemScreen(() => Promise.reject(new Error())),
      ).rejects.toThrow();
      expect(waiting.size).toBe(0);
      leave();
      expect(controller.status()).toBe('covered');
    });
  });

  // The dialogs of iOS show inside flust, over its lock screen.
  describe('with a file dialog open', () => {
    function openDialog(settings = { enabled: true, delay: MS_PER_MINUTE }) {
      const made = setUp(settings);
      void made.controller.withFileDialog(() => new Promise<string>(() => undefined));
      made.giveUp();
      return made;
    }

    it('closes it when flust locks, and not before', () => {
      const { controller, leave, back, pass, closeSheets } = openDialog();
      leave();
      pass(MS_PER_MINUTE - 1);
      back();
      expect(controller.status()).toBe('unlocked');
      leave();
      expect(closeSheets).not.toHaveBeenCalled();
      pass(MS_PER_MINUTE);
      back();
      expect(controller.status()).toBe('locked');
      expect(closeSheets).toHaveBeenCalled();
    });

    it('closes it after a long absence even if the screen lock is never read', () => {
      const { controller, leave, back, pass, closeSheets } = openDialog();
      controller.beforeDeciding(() => new Promise(() => undefined));
      leave();
      pass(MS_PER_MINUTE);
      back();
      expect(controller.status()).toBe('covered');
      expect(closeSheets).toHaveBeenCalledTimes(1);
    });

    it('closes it when a screen lock added meanwhile turns a paused lock back on', async () => {
      const { controller, leave, back, pass, closeSheets } = openDialog({
        enabled: false,
        delay: 0,
      });
      controller.beforeDeciding(async () => controller.setSettings({ enabled: true, delay: 0 }));
      leave();
      pass(1);
      back();
      expect(closeSheets).not.toHaveBeenCalled();
      for (let i = 0; i < 4; i += 1) await Promise.resolve();
      expect(controller.status()).toBe('locked');
      expect(closeSheets).toHaveBeenCalledTimes(1);
    });

    it('leaves it open with the lock off, however long the absence', () => {
      const { leave, back, pass, closeSheets } = openDialog({ enabled: false, delay: 0 });
      leave();
      pass(60 * MS_PER_MINUTE);
      back();
      expect(closeSheets).not.toHaveBeenCalled();
    });

    it('opens none once locked, and opens one again after the unlock', async () => {
      const { controller } = setUp(undefined, true);
      const open = jest.fn(async () => 'chosen');
      expect(await controller.withFileDialog(open)).toBe('locked');
      expect(open).not.toHaveBeenCalled();
      controller.unlock();
      expect(await controller.withFileDialog(open)).toBe('chosen');
    });

    it('opens none while a long absence is not judged yet', async () => {
      const { controller, leave, back, pass } = setUp();
      controller.beforeDeciding(() => new Promise(() => undefined));
      leave();
      pass(MS_PER_MINUTE);
      back();
      const open = jest.fn(async () => 'chosen');
      expect(await controller.withFileDialog(open)).toBe('locked');
      expect(open).not.toHaveBeenCalled();
    });

    it('opens none while flust has been away for too long, and one before that', async () => {
      const { controller, leave, pass } = setUp();
      const open = jest.fn(async () => 'chosen');
      leave();
      pass(MS_PER_MINUTE - 1);
      expect(await controller.withFileDialog(open)).toBe('chosen');
      pass(1);
      expect(await controller.withFileDialog(open)).toBe('locked');
      expect(open).toHaveBeenCalledTimes(1);
    });

    it('opens one with the lock off, however long the absence', async () => {
      const { controller, leave, pass } = setUp({ enabled: false, delay: 0 });
      leave();
      pass(60 * MS_PER_MINUTE);
      expect(await controller.withFileDialog(async () => 'chosen')).toBe('chosen');
    });

    it('counts it as a system screen', async () => {
      const { controller, leave } = setUp({ enabled: true, delay: 0 });
      await controller.withFileDialog(async () => {
        leave();
        expect(controller.status()).toBe('unlocked');
        return 'chosen';
      });
    });
  });

  describe('what waits for flust to be open in front', () => {
    const ask = (controller: ReturnType<typeof setUp>['controller']) => {
      const answer = jest.fn();
      void controller.whenOpen().then(answer);
      return answer;
    };
    const settle = async () => {
      for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
    };

    it('goes on at once when flust is open, and with the lock off', async () => {
      expect(await setUp().controller.whenOpen()).toBe(true);
      const { controller, back, leave } = setUp({ enabled: false, delay: 0 });
      controller.beforeDeciding(() => new Promise(() => undefined));
      leave();
      const answer = ask(controller);
      await settle();
      expect(answer).not.toHaveBeenCalled();
      back();
      await settle();
      expect(answer).toHaveBeenCalledWith(true);
    });

    it('goes on once a short absence is judged, and only then', async () => {
      const { controller, leave, back, pass } = setUp();
      let judge = () => undefined as void;
      controller.beforeDeciding(() => new Promise<void>((resolve) => (judge = resolve)));
      await controller.withSystemScreen(async () => {
        leave();
        pass(1);
      });
      const answer = ask(controller);
      back();
      await settle();
      expect(controller.status()).toBe('unlocked');
      expect(answer).not.toHaveBeenCalled();
      judge();
      await settle();
      expect(answer).toHaveBeenCalledWith(true);
    });

    it('waits for the unlock when flust locked, through the prompt of the phone', async () => {
      const { controller, leave, back, pass } = setUp();
      leave();
      pass(MS_PER_MINUTE);
      const answer = ask(controller);
      back();
      await settle();
      expect(controller.status()).toBe('locked');
      expect(answer).not.toHaveBeenCalled();
      await controller.withSystemScreen(async () => {
        leave();
        pass(1_000);
        back();
      });
      await settle();
      expect(answer).not.toHaveBeenCalled();
      controller.unlock();
      await settle();
      expect(answer).toHaveBeenCalledWith(true);
    });

    it('goes on once flust is back from a prompt that unlocked it, not while it is away', async () => {
      const { controller, leave, back, pass } = setUp(undefined, true);
      const answer = ask(controller);
      await controller.withSystemScreen(async () => {
        leave();
        pass(1_000);
        controller.unlock();
      });
      await settle();
      expect(answer).not.toHaveBeenCalled();
      back();
      await settle();
      expect(answer).toHaveBeenCalledWith(true);
    });

    it('is given up when flust is left locked, or stops', async () => {
      const first = setUp(undefined, true);
      const left = ask(first.controller);
      first.leave();
      await settle();
      expect(left).toHaveBeenCalledWith(false);

      const second = setUp(undefined, true);
      const stopped = ask(second.controller);
      second.stop();
      await settle();
      expect(stopped).toHaveBeenCalledWith(false);
    });

    it('is given up at once when asked for after the stop, until it watches again', async () => {
      const { controller, stop, back, leave } = setUp(undefined, true);
      stop();
      const answer = ask(controller);
      await settle();
      expect(answer).toHaveBeenCalledWith(false);

      controller.start();
      controller.unlock();
      expect(await controller.whenOpen()).toBe(true);
      leave();
      back();
      expect(await controller.whenOpen()).toBe(true);
    });
  });

  it('stays locked until unlocked, and tells its listeners', () => {
    const { controller, leave, back } = setUp(undefined, true);
    const listener = jest.fn();
    controller.subscribe(listener);
    leave();
    back();
    expect(controller.status()).toBe('locked');
    controller.unlock();
    expect(controller.status()).toBe('unlocked');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('opens at once when the lock is turned off, and ignores leaving then', () => {
    const { controller, leave, back } = setUp(undefined, true);
    controller.setSettings({ enabled: false, delay: 0 });
    expect(controller.status()).toBe('unlocked');
    leave();
    expect(controller.status()).toBe('unlocked');
    back();
    expect(controller.status()).toBe('unlocked');
  });

  it('decides only once the task run on return is done, with the settings it set', async () => {
    const { controller, leave, back, pass } = setUp({ enabled: false, delay: MS_PER_MINUTE });
    let finish: () => void = () => undefined;
    controller.beforeDeciding(
      () =>
        new Promise<void>((done) => {
          finish = () => {
            controller.setSettings({ enabled: true, delay: MS_PER_MINUTE });
            done();
          };
        }),
    );
    leave();
    pass(2 * MS_PER_MINUTE);
    back();
    expect(controller.status()).toBe('unlocked');
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.status()).toBe('locked');
  });

  it('stays covered while the task runs, and leaves the decision to a later return', async () => {
    const { controller, leave, back } = setUp();
    let finish: () => void = () => undefined;
    controller.beforeDeciding(
      () =>
        new Promise<void>((done) => {
          finish = done;
        }),
    );
    leave();
    back();
    expect(controller.status()).toBe('covered');
    leave();
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.status()).toBe('covered');
  });

  it('decides even when the task fails', async () => {
    const { controller, leave, back } = setUp();
    controller.beforeDeciding(() => Promise.reject(new Error('unreadable')));
    leave();
    back();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.status()).toBe('unlocked');
  });

  describe('when the clock cannot be read', () => {
    const HOUR = 60 * MS_PER_MINUTE;
    const ZERO = () => 0;
    const CASES = (['leaving', 'returning', 'both'] as const).flatMap((when) => [
      [when, 'kept', 1_000] as const,
      [when, 'moved back', -HOUR] as const,
    ]);

    it.each(CASES)('asks again: no reading when %s, with the date %s', (when, _, wallMs) => {
      const { controller, leave, back, pass, breakClock } = setUp();
      if (when !== 'returning') breakClock(ZERO);
      leave();
      expect(controller.status()).toBe('covered');
      breakClock(when === 'leaving' ? null : ZERO);
      pass(1_000, wallMs);
      back();
      expect(controller.status()).toBe('locked');
    });

    it.each([
      [
        'fails',
        () => {
          throw new Error('no clock');
        },
      ],
      ['is not a number', () => NaN],
    ] as [string, () => number][])('covers and asks again when it %s', (_, answer) => {
      const { controller, leave, back, breakClock } = setUp();
      breakClock(answer);
      leave();
      expect(controller.status()).toBe('covered');
      back();
      expect(controller.status()).toBe('locked');
    });

    it('stays open with the lock off', () => {
      const { controller, leave, back, breakClock } = setUp({ enabled: false, delay: 0 });
      breakClock(ZERO);
      leave();
      back();
      expect(controller.status()).toBe('unlocked');
    });

    // The prompt sends flust to the background on Android: asking again after it would never end.
    it('opens after the passcode prompt, on a phone whose clock never reads', async () => {
      const { controller, leave, back, pass, breakClock } = setUp({ enabled: true, delay: 0 });
      breakClock(ZERO);
      leave();
      back();
      expect(controller.status()).toBe('locked');
      await controller.withSystemScreen(async () => {
        leave();
        pass(5_000);
      });
      controller.unlock();
      back();
      expect(controller.status()).toBe('unlocked');
    });

    it.each([
      ['its grace is over', 'both', SYSTEM_SCREEN_GRACE_MS],
      ['the date moved back', 'both', -HOUR],
      ['only the leaving has no reading', 'leaving', 1_000],
      ['only the return has no reading', 'returning', 1_000],
    ] as const)('asks again after a system screen when %s', async (_, when, wallMs) => {
      const { controller, leave, back, pass, breakClock } = setUp({ enabled: true, delay: 0 });
      await controller.withSystemScreen(async () => {
        if (when !== 'returning') breakClock(ZERO);
        leave();
        breakClock(when === 'leaving' ? null : ZERO);
        pass(1_000, wallMs);
        back();
      });
      expect(controller.status()).toBe('locked');
    });
  });

  // The screen lock of the device is read on each return, which can take longer than the person does
  // to leave again.
  describe('when the app leaves again before the lock has decided', () => {
    const HOUR = 60 * MS_PER_MINUTE;
    const ON = { enabled: true, delay: MS_PER_MINUTE };
    const OFF = { ...ON, enabled: false };

    // `end(n)` ends the task of the nth return.
    function setUpTasks(settings = ON) {
      const made = setUp(settings);
      const tasks: ((settings?: typeof ON, fails?: boolean) => void)[] = [];
      made.controller.beforeDeciding(
        () =>
          new Promise<void>((done, reject) => {
            tasks.push((next, fails = false) => {
              if (next !== undefined) made.controller.setSettings(next);
              if (fails) reject(new Error('unreadable'));
              else done();
            });
          }),
      );
      const flush = async () => {
        for (let i = 0; i < 4; i += 1) await Promise.resolve();
      };
      return {
        ...made,
        awayFor: (ms: number, wallMs = ms) => {
          made.leave();
          made.pass(ms, wallMs);
          made.back();
        },
        end: async (nth: number, next?: typeof ON, fails?: boolean) => {
          tasks[nth - 1]?.(next, fails);
          await flush();
        },
      };
    }

    it.each([
      ['while it is away', [1, 0, 2]],
      ['after its return, in order', [0, 1, 2]],
      ['after its return, the last first', [0, 2, 1]],
      ['only for the last return', [0, 2]],
    ])('locks after an hour away, with the answer %s', async (_, ends) => {
      const { controller, awayFor, leave, pass, back, end } = setUpTasks();
      awayFor(HOUR);
      leave();
      if (ends[0] === 1) {
        await end(1);
        expect(controller.status()).toBe('locked');
      }
      pass(2_000);
      back();
      expect(controller.status()).not.toBe('unlocked');
      for (const nth of ends.slice(1)) {
        await end(nth);
        expect(controller.status()).not.toBe('unlocked');
      }
      expect(controller.status()).toBe('locked');
    });

    it('locks when the clock could not be read at the first return', async () => {
      const { controller, awayFor, leave, back, breakClock, end } = setUpTasks();
      leave();
      breakClock(() => 0);
      back();
      breakClock(null);
      awayFor(2_000);
      await end(1);
      await end(2);
      expect(controller.status()).toBe('locked');
    });

    it('opens when each absence is short, only in front and once all are judged', async () => {
      const { controller, awayFor, leave, back, pass, end } = setUpTasks();
      awayFor(40_000);
      awayFor(40_000);
      await end(1);
      expect(controller.status()).toBe('covered');
      await end(2);
      expect(controller.status()).toBe('unlocked');

      awayFor(40_000);
      leave();
      await end(3);
      expect(controller.status()).toBe('covered');
      pass(40_000);
      back();
      await end(4);
      expect(controller.status()).toBe('unlocked');
    });

    it('is not opened by the first answer while the last absence, a long one, is not judged', async () => {
      const { controller, awayFor, end } = setUpTasks();
      awayFor(2_000);
      awayFor(HOUR);
      await end(1);
      expect(controller.status()).toBe('covered');
      await end(2);
      expect(controller.status()).toBe('locked');
    });

    it('locks when the reading fails, and stays covered while it never ends', async () => {
      const { controller, awayFor, leave, back, end } = setUpTasks();
      awayFor(HOUR);
      expect(controller.status()).toBe('covered');
      leave();
      back();
      expect(controller.status()).toBe('covered');
      await end(1, undefined, true);
      expect(controller.status()).toBe('locked');
    });

    it('does not ask again for an absence that an unlock came after', async () => {
      const { controller, awayFor, leave, back, pass, end } = setUpTasks();
      awayFor(HOUR);
      await end(1);
      awayFor(HOUR);
      controller.unlock();
      leave();
      await end(2);
      expect(controller.status()).toBe('covered');
      pass(2_000);
      back();
      await end(3);
      expect(controller.status()).toBe('unlocked');
    });

    it('stays open when the first answer comes after a later one locked it and it was unlocked', async () => {
      const { controller, awayFor, end } = setUpTasks();
      awayFor(HOUR);
      awayFor(2_000);
      await end(2);
      expect(controller.status()).toBe('locked');
      controller.unlock();
      await end(1);
      expect(controller.status()).toBe('unlocked');
    });

    it('stays open after a passcode prompt left open too long, once the passcode came', async () => {
      const { controller, awayFor, end } = setUpTasks();
      awayFor(HOUR);
      await end(1);
      await controller.withSystemScreen(async () => awayFor(70_000));
      controller.unlock();
      await end(2);
      expect(controller.status()).toBe('unlocked');
    });

    // The passcode can be known before flust is told that it is back in front. The return then ends
    // the absence after the unlock, which does not settle it.
    it('asks again after such a prompt when the return comes after the unlock', async () => {
      const { controller, awayFor, leave, pass, back, end } = setUpTasks();
      awayFor(HOUR);
      await end(1);
      await controller.withSystemScreen(async () => {
        leave();
        pass(70_000);
      });
      controller.unlock();
      back();
      await end(2);
      expect(controller.status()).toBe('locked');
    });

    it('forgets the absences it judged while the lock was paused, and no later one', async () => {
      const { controller, awayFor, end } = setUpTasks();
      awayFor(HOUR);
      awayFor(HOUR);
      await end(2, OFF);
      expect(controller.status()).toBe('unlocked');
      awayFor(2_000);
      await end(3, ON);
      expect(controller.status()).toBe('unlocked');

      awayFor(HOUR);
      awayFor(HOUR);
      await end(4, OFF);
      await end(5, ON);
      expect(controller.status()).toBe('locked');
    });

    it('opens when the lock is turned off or paused meanwhile', async () => {
      const { controller, awayFor, leave, end } = setUpTasks();
      awayFor(HOUR);
      leave();
      await end(1, OFF);
      expect(controller.status()).toBe('unlocked');
    });

    it('still turns a paused lock back on at the return after it was read as paused', async () => {
      const { controller, awayFor, leave, back, pass, end } = setUpTasks(OFF);
      awayFor(2_000);
      leave();
      await end(1, OFF);
      pass(HOUR);
      back();
      await end(2, ON);
      expect(controller.status()).toBe('locked');
    });

    it('uses the delay set meanwhile', async () => {
      const { controller, awayFor, leave, end } = setUpTasks();
      awayFor(5 * MS_PER_MINUTE);
      leave();
      await end(1, { ...ON, delay: HOUR });
      expect(controller.status()).toBe('covered');
    });

    it('locks behind a system screen of flust that opens meanwhile', async () => {
      const { controller, awayFor, leave, back, end } = setUpTasks();
      awayFor(HOUR);
      await controller.withSystemScreen(async () => {
        leave();
        await end(1);
        expect(controller.status()).toBe('locked');
        back();
      });
      await end(2);
      expect(controller.status()).toBe('locked');
    });

    it('covers the content after a system screen kept open too long, until it has decided', async () => {
      const { controller, awayFor, end } = setUpTasks();
      await controller.withSystemScreen(async () => awayFor(SYSTEM_SCREEN_GRACE_MS - 1));
      expect(controller.status()).toBe('unlocked');
      await end(1);
      await controller.withSystemScreen(async () => awayFor(SYSTEM_SCREEN_GRACE_MS));
      expect(controller.status()).toBe('covered');
      await end(2);
      expect(controller.status()).toBe('locked');
    });
  });

  it('stops watching the app once stopped', () => {
    const { controller, stop, leave } = setUp();
    stop();
    leave();
    expect(controller.status()).toBe('unlocked');
  });
});
