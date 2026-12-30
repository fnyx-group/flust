# 0016 Lapse records and urge events

## Context

The lapse screen asks optional questions, where, when and in what context, and can adjust the if/then plan. A lapse logged by mistake must be undoable, with the previous streak, the answers and the plan restored exactly ([Relapse](../product/relapse.md)). Home shows a supportive line and holds rank unlocks for a few hours after a lapse, and offers the undo for the rest of the day, so the time a lapse was logged matters as much as the time it happened. The emergency screen records each visit for future statistics.

Lapses were stored as bare timestamps, and two lapses can share the same time, so a timestamp cannot identify a lapse. The journey was also saved by rewriting every lapse row, which gives the rows new ids.

## Decision

- Migration 3 adds `recorded_at` to `lapse`, a `lapse_detail` table and an `urge_event` table. Lapses stored before it have no `recorded_at`; they are never offered for undo and never start the hours that follow a lapse.
- A lapse is written and removed one row at a time, by id, in `src/data/lapse-repository.ts`. The journey repository no longer saves a whole journey, so ids stay stable and details never lose their lapse.
- `lapse_detail` holds the place, the context as risk moment ids, and the plan change as both plans. The previous plan is read from storage in the same transaction as the lapse, never taken from the screen, and is null when no plan could be read: the lapse then added one. A lapse with no question answered stores no detail. A detail row is deleted explicitly with its lapse, in the same transaction, since foreign keys are off on this connection.
- Undoing a lapse runs one transaction: the previous plan comes back if the plan is still the one the lapse set, or the plan it added is removed when there was none before, then the detail and the lapse are deleted. A lapse already gone, after a second tap, counts as undone. The session removes the same timestamp from the journey only once that transaction has committed. Streak, total and week strip are recomputed from timestamps. Ranks are not touched: logging a lapse never changes them.
- The undo is offered until the local midnight after the lapse was logged, and never less than an hour after it. The supportive line and the hold on rank unlocks last six hours after it was logged. A clock set back further than a window's length ends that window, so a lapse logged while the clock was far ahead never keeps it open for days.
- A lapse can be backdated within the current streak only, at least a minute after the last lapse or the start, so it never ends a streak of nothing.
- An urge event is written when the emergency screen opens and completed with its end and outcome (held, lapse or closed) when the screen is removed. "I had a lapse" hands the visit to the lapse screen, under a key in its route, which ends it as a lapse once the lapse is saved, or as closed when the user goes back without saving. Only the first outcome counts. A visit cut short by the app being killed keeps no end and no outcome.

## Consequences

- An undo restores the exact state from before the lapse, including when another lapse has the same time.
- A plan edited after a lapse is the user's newer choice and survives an undo of that lapse.
- The last lapse logged, not the latest by time, is the one an undo is about, which suits a backdated lapse.
- Urge events and lapse details are ready for statistics and pattern detection without a further migration.

## Update, 2026-12-28: a lapse logged with the clock ahead can be undone

Once the clock was right again, such a lapse was still to come. Home counted nothing, no other lapse could be logged until real time reached it, a month later for a clock a month ahead, and the undo was gone, since the clock had moved back further than its window. The undo is now offered as long as the last lapse logged is later than the phone's time. Nothing tells that case from a clock that is behind now, where the lapse is a true one, maybe old, and the one before it would be offered next. So, outside its usual window, the line gives the date of the lapse, and the undo asks for a confirmation that gives it again. The support line and the hold on rank unlocks keep their window.

Logging a lapse can also store ranks, which an undo leaves as they are ([0015](0015-rank-unlock-announcement.md#update-2026-12-28-a-lapse-stores-the-ranks-it-would-take-away)).

## Update, 2026-12-30: one line for the support and the undo

Home had two lines after a lapse, the supportive one for six hours and the one of the undo until midnight. They are now one, which shows for as long as the undo is offered. The hold on rank unlocks keeps its six hours.
