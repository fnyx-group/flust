# 0024 Lock wait

## Context

The system prompt limits biometric attempts, but cancelling it costs nothing, so the lock screen could be retried without end. A wait between attempts slows that down. It must not punish a prompt closed by mistake or by the system.

## Decision

- Failed and cancelled attempts count. Interruptions by the system, such as a call, do not, nor does a system lockout, which already has its own wait.
- The first two attempts are free. Then the wait grows: 30 seconds, 1, 5 and 15 minutes, then 1 hour at most (`waitAfter`, `src/domain/lock.ts`).
- The wait counts down on a clock that keeps running while the phone sleeps and that the date and time settings do not move: `SystemClock.elapsedRealtime` on Android, `CLOCK_MONOTONIC_RAW` on iOS, read through `modules/flust-privacy`. Changing the time, in the foreground or while the app is away, does not shorten it. `performance.now()` stops while the phone sleeps, which would have needed the wall clock to catch up. It is stored every ten seconds, and at each attempt, with the wall time it was saved at.
- The relock after time away reads the same clock ([0023](0023-app-lock.md)).
- When that clock cannot be read as the app leaves or as it returns, the lock asks again, whatever the chosen delay: the wall clock alone could have been moved back. On iOS the clock answers 0 on an error, and any answer that is not a positive number counts as no reading. The one exception is a system screen that flust opened itself, such as the passcode prompt, with no reading at either end: the wall clock then decides, with the one-minute grace of [0023](0023-app-lock.md), and a date moved back locks. Otherwise a phone whose clock never reads would lock again after each unlock, and keep the person out of their own data. Such a phone asks at each return. The exception covers every system screen flust opens, not the passcode prompt alone: a backup or an export would otherwise open its save dialog over the lock screen, right after the passcode it asks for, and cut off an unlock that had started, which can count as a failed attempt.
- After a restart, the wall time since it was saved is taken off. A clock set back gives no credit.
- A successful unlock clears the attempts. A stored value that cannot be read counts as no attempts.

## Consequences

- A restart can lose up to ten seconds of wait. Moving the clock forward can shorten a wait across a restart of the app or the phone, but needs the phone unlocked, which is already the passcode.
- A second native module, small, for both platforms.
- The wait is shown in seconds under a minute, then in whole minutes, rounded up.

## Update, 2026-12-24: an attempt that never answers

An attempt that the system leaves unanswered does not count. If its answer comes late, it counts only while the person is still in front of the same lock screen and has not tried again ([0023](0023-app-lock.md#update-2026-12-24-a-system-screen-that-never-answers)).

Known limit, older than this update: on Android, a prompt that the system closes, such as when the person leaves flust, counts as an attempt. Android reports it as canceled (`ERROR_CANCELED`), and `expo-local-authentication` gives that the same `user_cancel` as a prompt closed by the person. The rule on interruptions above holds on iOS, which tells the two apart.
