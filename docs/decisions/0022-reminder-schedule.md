# 0022 Reminder schedule

## Context

Nothing runs in the background to decide whether to remind someone today ([0021](0021-local-notifications.md)). Reminders must therefore be planned in advance, and must stop on their own when the app is no longer opened, so flust never nags someone who stepped away ([Vision](../product/vision.md)).

## Decision

- `planReminders` (`src/domain/reminders.ts`) plans every reminder until a return message seven days ahead, and is called again whenever the app comes to the foreground or what reminders depend on changes. The plan replaces the previous one as a whole.
- Spacing, in local days:
  - The check-in counts from the last check-in, or from the day before the reminder was turned on: days 1, 2, 3, 5 and 7, skipping days that already have one. Once those days have passed, it counts again from the day before the plan is made, so an open without a check-in still brings the evening reminder.
  - The thought and the evening risk moment count from today: days 0, 1, 2 and 4.
  - The weekend risk moment comes once, on the next Saturday.
  - Risk times are fixed: 22:30 for "in bed at night", Saturday 10:00 for "the weekend". Other risk moments have no time and give no reminder.
- At most two routine reminders a day, two hours apart, then one a day from the third day. The check-in wins over the thought. Risk reminders are exempt from the cap and from the two hours, since the person turned them on for that exact moment; they keep their own spacing.
- The rank reminder is planned for when the next rank is reached (`nextRankAt`), or once every rank is unlocked the next yearly seal (`nextSealAt`, [0061](0061-yearly-seals.md)), held for six hours after a lapse is logged, and moved into 09:00 to 22:00. It keeps its instant across a time zone change, unlike the others, which keep their wall time.
- The return message, "Your space is here whenever you like", is the last notification, at the check-in time or 19:00. Nothing follows it.
- There is no reminder after a lapse.
- Texts are neutral and never say what flust is about. A tap opens the check-in for its reminder, and home for the others.
- When notifications are no longer allowed, every reminder is stored as off, so allowing them again never turns one back on by itself. The check-in counts from the day it is turned on again.
- An erase pauses planning and waits for a plan being made before it cancels everything, then cancels again once the data is gone, so no plan made from erased data lands.

## Consequences

- Someone who stops opening the app gets at most a week of reminders, thinning out, then one last message, then silence.
- A risk moment right after the check-in, such as 22:30 after 21:00, gives two reminders that evening.
- Each open plans again from that day, so regular use keeps the full rhythm.
- A wall time skipped by a clock change moves forward by the gap, as in [0013](0013-local-time-to-utc.md).

## Update, 2026-12-27: no more quotes

The quote of the day, called the thought above, was removed with the quotes of home. The spacing of the other reminders does not change.

- The cap of routine reminders a day and the two hours between them are gone with it: the check-in is the only routine reminder left, and it comes once an evening at most. Where a clock change skips the hour before midnight, as in Nuuk, one set at 23:30 comes at 00:30 the next day.
- The quotes already planned on a phone are cancelled with no code of their own the first time flust opens after the update: it plans everything again, and a plan replaces the one before as a whole. With the lock on, nothing is planned before the first unlock, and Android sets the old alarms again after the update. Until then the phone can still show quotes, for seven days at most, as no plan goes further. When the quote was the only reminder on, the plan is empty, and the return message goes with it.
- There is no migration. The settings are one JSON value: the quote is left out as it is read, and is gone from the value the next time a reminder is changed. Until then, the version before still finds it on, there or in a backup ([0054](0054-encrypted-backup.md#update-2026-12-27-no-more-quotes)).

## Update, 2026-12-27: plainer texts

The return message now says "How are you doing these days?", and the one before a risk moment "How are you?". They say nothing more about the app than before, and their schedule does not change. The reminder of the risk moments is now called "Moments à risque", since the statistics speak of hours, and its line names the evening and the weekend, the only two with a time.

## Update, 2026-12-28: reminders that follow

- A backup restored on another phone brings its reminders, but not the permission, and they went off without a word. When a reminder is on and this phone has never shown the system's prompt for flust, flust now asks for the permission once, as soon as the restored data is open and flust is unlocked. A refusal turns every reminder off, as before. A phone where it was refused earlier is never asked again, and its restored reminders go off as when the permission is taken back.
- The prompt is not part of the sync: an erase waits for the sync, and a prompt can stay without an answer. Until it has one, the settings keep the reminders on and nothing is planned.
- Android counts the question as asked from the moment the prompt opens, and then reads as if it had been refused. So flust stores that its prompt waits for an answer, under `reminder-prompt` in the settings, before it opens it, and no sync turns a reminder off meanwhile. This holds wherever flust asks: after a restore, from the switch of a reminder and in the onboarding, which all go through `src/features/reminders/ask-for-notifications.ts`. If it cannot be stored, flust does not ask. When flust is killed with the prompt up, the next launch asks again rather than take that for a refusal. This setting stays on the phone: a backup does not hold it.
- Changing the risk moments in "Raisons et plans" plans the reminders again at once, not at the next return to the app.
- A check-in reminder turned on while the phone's date was ahead counts from today once the date is corrected, instead of waiting for the day it was turned on.
- On a Saturday after 10:00, the reminder of the weekend is planned for the next Saturday. It was looked for on that day only, and left out. It still never comes after the return message.
- On Android, delivering a reminder takes only that one off the stored list. Doze can hold two alarms and let them through together: the first one delivered took the other, already past, with it, and that one never showed.
- The reminders screen says that notifications are blocked only once they were refused or turned off. A phone that was never asked has nothing blocked: turning a reminder on asks.

## Update, 2026-12-30: a reminder from the statistics

A reminder accepted from the statistics ([0072](0072-reminder-suggestion.md)) is planned like those of the risk moments. With a weekday, it comes once, the next time that day and time are still to come. Without one, it comes on days 0, 1, 2 and 4. It has the same text and opens home. When it falls at the very time of a risk moment, one of the two is planned.

When the next weekly one falls on the day of the return message, seven days ahead, it takes the place of that message, whichever of the two would come first, and nothing follows it. Otherwise it would come after the return message, and be left out of every plan for someone who opens flust once a week, on that day and after its time. The plan still ends with one last notification, then silence.

It goes off with the others when notifications are no longer allowed.
