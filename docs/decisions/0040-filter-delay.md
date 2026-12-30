# 0040 Filter delay

## Context

The content filter must be hard to weaken in a weak moment and easy to strengthen ([0038](0038-content-filter.md)). Turning it off, or turning Strict YouTube off, needs a wait long enough for an urge to pass. That wait must survive what someone could do to shorten it: closing the app, changing the date and time, or restarting the phone. The lock wait of [0024](0024-lock-wait.md) already counts on a clock that runs during sleep, but its resume after a restart trusts the wall clock, so moving the date forward and restarting the app shortens it. That is acceptable for the lock, which already needs the phone unlocked, and not for the filter.

## Decision

- Turning the filter or Strict YouTube on is immediate. Turning either off creates a request that waits 20 minutes, then asks for confirmation, and expires if it is not confirmed within the next 10 minutes. The window counts from the end of the wait, not from when flust is opened.
- One request at a time, as one countdown over the wait and the window (`src/domain/filter-request.ts`). Asking to turn the filter off replaces a request about Strict YouTube with a new full wait. The Strict YouTube switch is disabled while a request waits, and the Filter switch while a request to turn it off waits.
- Cancelling is immediate. The filter keeps protecting until the request is confirmed. A request about something already off, such as a filter turned off in the system settings, is cleared.
- The request lives in the encrypted database (`filter-request` setting), with the time left, the wall time, the phone's elapsed time since boot (`SystemClock.elapsedRealtime`) and the boot count (`Settings.Global.BOOT_COUNT`, read through `modules/flust-privacy`).
- On reading it back, within the same boot only the elapsed clock counts, so the date and time settings and a restart of the app change nothing. After a reboot, the time since boot counts, never more than the wall clock moved since the request was saved: the time the phone was off is never credited, and a userspace reboot, which counts a new boot while the elapsed clock keeps running, does not credit the phone's whole uptime. Where there is no boot count, as on iOS until lot 3, the wall clock counts and a clock set back gives nothing, as in [0024](0024-lock-wait.md).
- While the screen is open, the countdown runs on the continuous clock of [0024](0024-lock-wait.md) and is saved every ten seconds, as for the lock wait.
- The confirmation is a sheet, not the device authentication: the 20 minutes are the friction. Neither of its buttons is red, since turning the filter off can be undone at once.
- No notification when the wait ends.

## Consequences

- A reboot during the wait loses the time the phone was off and the time since the request was last saved. The request is saved only while the filter screen is open, so someone who left it before restarting the phone loses everything since then. The wait only grows.
- Clear data in the Android settings removes the request together with everything else, and turning the VPN off in the system settings stops the filter at once. Both are known limits of the design, and flust shows the filter as inactive.
- Someone who leaves during the wait comes back to an expired request when more than 10 minutes passed after its end, and has to ask again.
- The lock wait keeps its rule. It could move to the boot count later.

## Update, 2026-12-22: the wait on iOS without the date

This replaces the rule for a phone without a boot count, which followed the date. It is in place before the iPhone filter has screens. With a boot count, nothing changes. An Android phone that does not give its boot count follows this rule too.

iOS gives apps no public boot count, and flust adds no identifier of the boot. The time since the last save comes from the two readings of the elapsed clock alone:

- The clock is at or past the saved one: the difference counts. Without a reboot, it is the real time. After a reboot, it is less than the real time, since the clock started again after the save.
- The clock is behind the saved one: the phone rebooted after the save, so the time since boot counts, all of it after the save. The time the phone was off is not credited, as on Android.

Neither counts more than the real time, after any number of reboots, so moving the date never ends the wait early.

The first case cannot tell a reboot followed by a longer uptime from no reboot. Counting too little is safe for the wait, but not for the 10 minute window: a request saved in its window could have been confirmed days later. The window and the expiry therefore also look at the date, which can only end a request sooner:

- The longer time is the time since boot, never more than the date moved since the save, which is what Android credits after a reboot. It is used only when it is longer than the certain time.
- A request that has run out on the longer time is expired, even if the wait is not certain to be over.
- Once the wait is over on the certain time, the window runs on the longer one. Until then, the longer time changes nothing else.

From the same save, an iPhone therefore never leaves more time to confirm than Android would. In exchange, a date moved forward past the end of a request, at most 30 minutes ahead, ends it when the filter screen opens again, or since the update of 2026-12-30 when flust starts again, if the phone has been up that long. The filter stays on, and a new request waits 20 minutes. A smaller move can shorten the window, never the wait. A date set back changes nothing without a reboot. After one, it can hide the longer time, as it does on Android.

What the rule asks of the clock, `CLOCK_MONOTONIC_RAW` in `modules/flust-privacy`, checked on 22 December 2026:

- It counts sleep. Apple's `clock_gettime` manual page says that `CLOCK_UPTIME_RAW` works in the same manner, "but that does not increment while the system is asleep", and Apple gives `CLOCK_MONOTONIC_RAW` as the equivalent of [mach_continuous_time](https://developer.apple.com/documentation/kernel/1646199-mach_continuous_time), which increments "including while the system is asleep".
- The date does not move it. The manual page says that it is "unaffected by frequency or time adjustments".
- It starts again at boot. Apple does not promise this: both pages say "an arbitrary point". In [Apple's published kernel](https://github.com/apple-oss-distributions/xnu), it is the processor's own counter, or the uptime plus the time asleep, and nothing found there keeps it across a reboot. A counter that kept running through a reboot would still be right, since the difference would be the real time. Only a clock that started again far ahead of the time since boot would count too much. The [manual checklist](../development/manual-checklist.md#ios) checks it on an iPhone.

Three details go with the rule:

- The clock is read after the stored request. Read before, it could be behind a save that landed in between, which would look like a reboot.
- When the clock cannot be read, nothing is saved or counted: a new request is refused as one that could not be saved, and a stored one stays as it is and is not shown until the clock can be read. The countdown on the screen stands still meanwhile, then counts from the last good reading, since that time did pass. When there was none, it starts at the first one. Apple's function answers 0 on an error, which counts as unreadable.
- The time left is saved as a whole number of milliseconds, rounded up. The iOS clock has fractions, which made the saved request unreadable and lost it.

The stored value keeps its format, which has had the elapsed time since its first version. A value without it reads as no request, so the filter stays on. The lock wait keeps the rule of [0024](0024-lock-wait.md).

## Update, 2026-12-30: one request for every screen

The filter's screen can be open twice: a tap on a reminder opens another home over it, and it stays mounted. Each screen kept its own copy of the request, counted it and saved it every ten seconds. A request cancelled on the second screen could still be confirmed on the first, came back after a restart once the covered screen had saved it again, and took the place of a new one with the time of the old one.

The request is now held in one place that every screen reads (`src/features/filter/stored-request.ts`), on Android and on the iPhone. The apps blocked on an iPhone use the same code for theirs ([0071](0071-block-apps-on-iphone.md)). The wait, the window and the stored format do not change, and a request saved by an earlier version is read as before.

- Cancelling, asking again and the time left are the same on every screen. While a confirmed request is being applied, no screen can cancel it.
- A request about something that is already off is dropped by the place that holds it, which reads the filter itself at that moment. A screen only says when to look: one that is covered may still show the filter off, as it was before it was turned on again on the other screen.
- When it is confirmed, flust reads the saved request again. Another one, a wait that is not over, or a request that cannot be read turns nothing off, and the screen says that the filter could not be turned off.
- The request is read from the database once for each launch, no longer each time the screen opens. On an iPhone, a date moved forward can therefore end a request only when flust starts again.
- A cancel that could not be written is written again when the screen next opens.
- A cancel is lost if flust is closed before a slow storage has written it. The request then comes back at the next launch, with the time that really passed since it was made.
- Known limit: a request that was just applied can come back in the same way, if flust is closed before a slow storage has cleared it. It is dropped when the filter's screen finds the filter, or Strict YouTube, still off. If it was turned on again meanwhile, the request waits or asks to be confirmed, with the time that really passed, and nothing turns off without that confirmation. Clearing it before it is applied would lose it when the filter cannot be turned off.
