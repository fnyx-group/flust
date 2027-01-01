# 0059 Statistics

## Context

V0.3 adds statistics: a calendar of clean days, the history of streaks, frequent contexts and risky hours ([Features](../product/features.md#statistics)). The data they need is already stored: the journey and its lapses, the place and context of each lapse, the visits to the emergency screen ([0016](0016-lapse-records-and-urge-events.md)) and the check-ins ([0018](0018-daily-check-in.md)). Patterns never read the journal, and a lapse is never shown as a failure ([Relapse](../product/relapse.md)).

## Decision

- The statistics are computed on the device each time they are shown, from what is already stored. Nothing is added to the database and nothing leaves the phone. They read the journey, the lapses with their place and context, the start and outcome of each visit to the emergency screen, and the context of the check-ins. They never read the journal, its notes or their dates.
- The calendar shows one month at a time, from the month of the journey's first local day to the current month. A day up to today follows the week strip's rule: clean from the first local day on unless a lapse was logged that day, today in progress until a lapse is logged, and the days before the start kept apart. Days after today are not counted. The month's count is of clean days only, so a day with a lapse and today are never counted as missing. A day with a lapse has a grey ring, never a cross or red. Days before the start and days to come are dimmed, without a ring, so that a whole month stays easy to read. These are calendar days, like the week strip's: they are not the total clean days of the ranks, which counts whole periods of 24 hours, so the screen never shows the two side by side.
- The history of streaks lists the streak in progress, then the earlier ones, latest first, each from the start or a lapse to the next lapse. It names no record. An earlier streak shorter than a minute, between two lapses logged one after the other, is left out, since it would read "0 h 00". The whole days of the streaks add up to the total clean days of the ranks.
- Frequent contexts count the risk moments of the lapses and of the check-ins together, since both use the same presets, once per lapse or check-in. The places count the lapses' places. Both are sorted by count, then in the order of the presets, and keep the five most frequent. A context or place is named as the most frequent only when it comes strictly most often.
- Risky hours count the lapses and the starts of the visits to the emergency screen in six slots of four hours of the local day, from midnight. A visit that ended in a lapse is left out, since its lapse is counted. Lapses and visits store no UTC offset, so their hour is read with the phone's current zone rules, as the week strip reads their day. Check-ins have no hour and are not counted. A slot is named only when it holds strictly the most events.
- A ranking or a time of day shows only from three events: three lapses or check-ins with a context, three lapses with a place, three lapses and visits. Below that, it would say more about chance than about the person.
- A place, risk moment or outcome this build does not know is dropped and the rest of its row kept, since it only adds to a count. A lapse or visit whose time cannot be read is left out.

## Consequences

- The statistics work offline, on Android and iOS alike, with no migration, no permission and no dependency.
- Risky hours and the calendar move with the phone's zone: after a move abroad, past lapses are read in the new zone, as the week strip already does.
- A visit to the emergency screen that ended in a lapse is not counted when the lapse was undone, since only the lapse records it.
- A visit closed without an answer counts as an urge, since the person opened the emergency screen. A screen opened by mistake adds one event.
- The "Heures à risque" reminders keep their fixed times ([0022](0022-reminder-schedule.md)). The statistics do not change them.

## Update

With the redesign "Ondes", the screen also shows the streak in progress and the total clean days, between the calendar and the streaks. The total and the calendar's count can then be read together. A line under the two figures says why they can differ: the total counts whole days of 24 hours, the calendar the days without a lapse.

## Update, 2026-12-27: no zero

The total waits for the first whole day, and the count of a month for its first clean day. A streak shorter than an hour is written in minutes, and one in its first minute shows in the list alone. While the phone's time is before the start of the streak in progress, the screen says that the time seems wrong instead of a count.

The risky hours are now called "Heures plus dures", and the frequent contexts "Ce qui revient souvent". The line under the hours names what they count: the lapses and the visits to the emergency screen, not the check-ins.

## Update, 2026-12-30: the urges held

The statistics now say how many urges the person held, in all and in the current month: "Tu as tenu 12 fois, dont 3 ce mois-ci."

- Only a visit ended with "J'ai tenu" counts. One closed without an answer, or cut short, has no known end: it is neither held nor lost, and the screen does not mention it. There is no share of the urges held, no target and no streak of them, since each would turn the other visits into failures.
- A visit opened less than 20 minutes after the last one counted, the countdown of the emergency screen, is the same urge. So a second visit by mistake, or a button pressed again and again, adds three an hour at most. The time between two starts is used rather than the end of the first one, which can be far ahead after a change of the phone's clock.
- A very short visit counts: the length says nothing sure, and the person said they held. So does one followed by a lapse.
- The month is the current one in the phone's zone, whatever the month shown by the calendar. A month without any is left out of the sentence rather than given as a zero.
- Nothing is added to the database: the outcome of each visit was already stored ([0016](0016-lapse-records-and-urge-events.md)).

## Update, 2026-12-30: a suggested reminder

Under the harder hours, flust can suggest a reminder before the ones that come most often. It counts the same lapses and visits, with thresholds of its own: three events are enough to draw bars, not to suggest something. The rule is in [0072](0072-reminder-suggestion.md). The reminders of the risk moments still keep their fixed times.

## Update, 2027-01-01: what each number counts

Two lines now say how the screen counts, in place of leaving the person to guess.

- Under the two figures: "Le calendrier suit les dates. Pour ta série et ton cumul, un jour compte après 24 heures." It shows from the first day, and no longer only once the total is above zero. Someone who starts in the evening sees a clean day in the calendar the next morning, and a streak of a few hours.
- Under the urges held, once there is one: "En l'espace de 20 minutes, flust ne compte qu'une envie." It does not say that two urges less than 20 minutes apart count as one. With urges at 9:00, 9:15 and 9:30, the last one counts, though it comes 15 minutes after the one before: the time runs from the last urge counted.
