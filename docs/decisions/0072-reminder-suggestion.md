# 0072 A reminder suggested from the statistics

## Context

The statistics show the hours that are harder ([0059](0059-statistics.md)), and the person has to think of a reminder by themselves. The reminders of the risk moments only have two fixed times ([0022](0022-reminder-schedule.md)). An idea of the [features](../product/features.md) was to suggest a reminder for the hour where urges and lapses come most often. A suggestion made on too little would say something false about the person, and one that comes back would nag.

## Decision

flust suggests one reminder, before the time of the week where lapses and urges come most often: "Le dimanche, c'est souvent plus dur entre 20 h et minuit." It is computed on the phone, in `src/domain/reminder-suggestion.ts`, each time the statistics are read.

What is counted:

- The same events as the harder hours: the lapses, and the visits to the emergency screen that did not end in one. The contexts of the lapses and the check-ins say nothing of an hour and are not used. The journal, the notes and the notes of the check-ins are never read.
- The 56 local days before today, so that each weekday comes eight times. Today is not over, and what is older may no longer be true.
- Each slot of four hours of a day that had at least one event counts once, however many it had: one bad evening is one evening. Lapses and visits are read on the wall clock, in the phone's zone, as in the statistics. A lapse logged later counts on the day and at the hour stored with it. That hour may not be one the person chose: the lapse screen starts from an hour before now, and choosing only another day keeps it. flust does not store whether the hour was chosen, so it cannot tell. Such a lapse counts all the same, at an hour that can be wrong.

What is needed, for a weekday first, then for any day:

| Suggestion          | Count                                                            | Concentration                                                                         |
| ------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| One weekday         | At least 4 of the 8 weeks                                        | At least half of all the slots counted, and strictly more than any other weekday slot |
| Any day of the week | At least 16 days, in at least 4 weeks and on at least 4 weekdays | At least half of all the slots counted, and strictly more than any other slot         |

- Four weeks of eight is the least that "often" can honestly mean for a weekday. For someone whose events all fall in the evening, on days drawn at random, a simulation passes both thresholds in 7 percent of the draws at worst, with eight evenings, and in 2 percent or less from nine on. The card therefore says what it counted, and gives neither a cause nor a prediction.
- Sixteen days of 56 is two a week on average. Under that, neither "often" nor a reminder every day would be fair. The four weeks keep out a few hard weeks in a row, and the four weekdays a pattern of two or three days, for which a reminder every day would be too much.
- With less than half of everything, the hard moments are spread out, and a reminder before one of them would miss most of the others.

The reminder:

- It comes half an hour before the slot: 07:30, 11:30, 15:30, 19:30, or 23:30 the evening before for the hours after midnight. Nothing is suggested for 4 to 8 in the morning, since the reminder would wake the person up.
- It is one more reminder of the settings, `harderHours`, with a weekday or none, a time and a switch. It shows in the reminders screen, where its time can be changed and where it can be turned off. A weekly one stays with its night when its time crosses midnight: moved from Saturday at 23:30 to 00:15, it goes to Sunday, and back. Only a move between the evening, from 18:00, and the hours before 4 in the morning changes the day: a reminder of Sunday at 07:30 moved to 03:30 stays on Sunday. It has the neutral text, the spacing and the tap of the reminders of the risk moments. When it falls at the very time of a risk moment, one of the two is planned. At the time of the check-in, both come.
- A yes asks for notifications as a switch of the reminders screen does, and not before. If they are refused, nothing is added and nothing is remembered: the card stays, with the way to the phone's settings.

When it shows:

- On the statistics screen, under the harder hours it comes from. Home keeps its place for the urge button, the streak and the low mood card, and does not scroll on a small phone. The person reads the statistics when they have the time to think about them, not in the middle of an urge.
- Never in the six hours after a lapse is logged, the window that also holds the rank unlocks ([0016](0016-lapse-records-and-urge-events.md)), counted from when it was logged and not from when it happened.
- Never while the reminder of an earlier suggestion is on, nor when a reminder that is on already comes at that time: one of a risk moment from an hour before to the end of the slot, or the check-in within an hour, on either side of midnight.
- An answer, yes or no, is kept with its day, in the settings under `reminder-suggestion`. The same moment is never suggested again. An answer for one weekday also holds for any day at that time, and an answer for any day for each weekday at that time. Another moment can come after 56 full days, once none of the days behind the last suggestion count any more. An answer given with the clock ahead makes flust wait longer, never less. When an answer cannot be stored, the card stays and says so.

Both are values of the `setting` table, so there is no migration. A backup holds them, a restore brings them back, and erasing removes them. The readable export has no setting ([0055](0055-readable-export.md)), so it holds neither.

## Consequences

- Someone who never opens the statistics never sees a suggestion.
- A hard time cut by the edge of a slot, such as Sunday from 23:00 to 01:00, counts in two slots and may never reach the threshold. flust then says nothing.
- A weekly reminder due on the day of the return message takes its place, so it also comes to someone who opens flust only on that day, after its time ([0022](0022-reminder-schedule.md)).
- A few lapses logged later with only their day chosen, at the same time of day, can weigh on the hour that is suggested.
- A yes after another reminder of this kind was turned off replaces it.
- A suggestion not answered stays under the hours, and goes away by itself when it is no longer true.
- A move to another zone shifts the past events with the phone's clock, as in the statistics, and can change what is suggested. A reminder already accepted keeps its wall time.
- An older flust that restores a newer backup leaves out the answers and the reminder, as any setting it does not know.
