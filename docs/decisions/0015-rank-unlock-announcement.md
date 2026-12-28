# 0015 Rank unlock announcement

## Context

The rank unlock screen must appear when a rank is reached, whether the app was open or closed, and only once per rank ([Ranks](../product/ranks.md)). The rank shown elsewhere, on the home badge and the ranks tab, follows total clean days at once, before any rank is stored. The check runs on a clock, so it can fire several times for the same unlock before React commits the change, and the screen must not cover the emergency screen or appear in the middle of a navigation.

## Decision

- Home checks for unlocks with `pendingUnlock` on each tick of its minute clock ([0014](0014-minute-clock.md)), which also ticks when the app returns to the foreground, and when Home regains the focus. It only checks while Home is focused.
- A rank is stored when its unlock screen is opened. Unlocked and announced are therefore the same thing: a stored rank is never announced again.
- The session owns an announcer that records announced ranks in a set updated synchronously, before the session state and the storage write. A second check before React commits finds the ranks already announced and does nothing.
- A failed write is not retried. The ranks stay in the session for this run and are announced again on the next launch. No rank is lost, since the total still reaches them.
- The unlock screen receives the ranks and the total as route parameters and only displays them. Malformed parameters redirect to Home. Production builds register no URL scheme, so no link can open it ([0035](0035-no-url-scheme-in-production.md)).

## Consequences

- The unlock screen appears within the minute a rank is reached, since a clean day of the current streak always ends on a tick of the clock.
- A rank reached while another screen is open is announced when the user comes back to Home.
- A journey started in the past at the onboarding shows its unlock screen as soon as Home appears.

## Update, 2026-12-28: a lapse stores the ranks it would take away

A rank shows on home as soon as the total reaches it, but it is stored when its screen opens, which waits for six hours after a lapse. A second lapse logged in those hours can lower the total by a day, and the rank already shown went down, against the rule of [Ranks](../product/ranks.md).

- Logging a lapse now stores, in the same transaction, the ranks reached before it that the total after it no longer reaches, and the yearly seal in the same way ([0061](0061-yearly-seals.md)). The lapse screen says that this rank is kept.
- A stored rank is never announced, so these ones have no unlock screen. Opening it later would announce a rank with a total under its days.
- When the lapse takes no rank away, nothing is stored: the ranks reached meanwhile get their screen once the hours after the lapse are over, as before. When it takes one away, the ranks under it that were waiting are stored with it, since ranks unlock in order, and get no screen either.
