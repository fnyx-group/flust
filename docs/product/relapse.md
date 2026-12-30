# Relapse

This document describes how flust responds when the user logs a lapse.

## Background

The design starts from the abstinence violation effect described by Marlatt: after breaking a rule of abstinence, someone may see the lapse as proof of personal failure ("I have ruined everything"), which would make further use more likely. Studies on tobacco disagree about it: in [one of them](https://pmc.ncbi.nlm.nih.gov/articles/PMC3296289/), with 203 smokers, guilt and self-blame after a first lapse did not predict a relapse. The same study found that the less confident people were after a lapse, the sooner the next one came, and calls its support for Marlatt's model mixed. Never shaming the person does not depend on it. The goal of flust is to stop a single lapse from turning into a spiral.

## In the moment

The lapse screen opens from the emergency screen ("I had a lapse") or from the discreet "I had a lapse" text button under the home button. It:

- shows the message "A lapse, not a reset",
- shows the total clean days kept and the streak that just ended, and that the rank is kept,
- restarts the streak, which counts minutes, then hours again,
- asks optional questions: where it happened (bedroom, bathroom, living room, work, transport, elsewhere), when (now by default, or earlier within the streak that just ended, at least a minute after the last lapse or the start), and the context (the risk moment presets),
- offers to adjust the if/then plan, prefilled with the current plan.

Every question can be left without an answer. "Save", always in view, logs the lapse with what was filled in, and with nothing filled in, logs it now without any detail. It is the only button that does. Going back logs nothing. If the user closes the app during or after the lapse screen, no follow-up alert is sent.

## The following hours

- Until local midnight, and at least an hour after the lapse is logged, one short line shows on home, under the wave: "It's good that you logged it.", with the button that undoes the lapse.
- No rank unlock screen appears for six hours after the lapse is logged. A rank reached meanwhile shows on the badge at once and is announced when they end.
- If reminders are on, the app sends at most one gentle reminder. Its text is neutral, like every notification.

## The next days

The check-in does not mention the lapse.

## Over time

The statistics screen shows patterns from lapses, visits to the emergency screen and check-ins: the frequent contexts, the places, and the risky hours, in plain words when one part of the day stands out, for example "It's often harder between 20:00 and midnight." See [Features](features.md#statistics) and [0059](../decisions/0059-statistics.md).

When one time of the week clearly stands out over the last eight weeks, flust suggests a reminder before it, once, on the same screen. It states what it counted, never a cause, and never shows in the six hours after a lapse is logged ([0072](../decisions/0072-reminder-suggestion.md)). flust does not suggest a plan from these patterns. That is kept as an idea ([Features](features.md#suggestions-from-patterns)).

The patterns are computed on the device only. Nothing is sent anywhere.

## Never

- A big reset animation.
- Red color.
- Rank loss.
- A disappointed tone.
- Guilt notifications.
- Crosses on a calendar.
- A comparison with the record streak right after a lapse.

## Special cases

- However frequent, lapses never lead flust to suggest talking to someone today: only low moods do, below. A gentle suggestion to talk to someone is kept as an idea ([Features](features.md#suggestions-from-patterns)).
- When the three most recent check-ins of the last 14 local days all have a mood of 1 or 2, home shows a calm card. It suggests talking to someone close or to a professional, and reminds the user to call the local emergency number if they are in danger. It can be closed for the day, and opens the help page with the numbers of the device's country. See [0018](../decisions/0018-daily-check-in.md) and [0027](../decisions/0027-offline-help-resources.md).
- The app never reads the journal. The patterns use lapses, visits to the emergency screen and check-ins only, and the calm card the check-ins only.
- A lapse logged by mistake can be undone from the "Undo" button that follows "It's good that you logged it." on the home screen, until local midnight and never less than an hour after it was logged. One that is later than the phone's time, such as after the clock was ahead, can be undone until real time reaches it: the line then gives its date, and a sheet asks first, since it may be an old lapse seen with the clock behind. The previous streak, the answers and the plan are restored. See [0016](../decisions/0016-lapse-records-and-urge-events.md).

## Related documents

- [Ranks](ranks.md): why the rank is never lowered.
- [Scenarios](scenarios.md): edge cases around lapses and dates.
- [0004 Relapse model](../decisions/0004-relapse-model.md): the decision behind this behavior.
