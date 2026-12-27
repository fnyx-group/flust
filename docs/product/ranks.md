# Ranks

Ranks give the user a sense of progress that a lapse cannot take away.

## Rule

The rank depends on total clean days, never on the current streak. A lapse restarts the streak but keeps total clean days, so it never lowers the rank. A rank, once unlocked, stays unlocked.

## Total clean days

Total clean days are computed from the start point and the lapses, never counted with a running timer. The lapses split the journey into segments: from the start to the first lapse, from each lapse to the next, and from the last lapse to now. Each segment counts its whole days, the elapsed time divided by 24 hours and rounded down, and the total is the sum over all segments. Segments are capped at now: a lapse recorded after now, because the clock is behind, ends its segment at now, so time that has not elapsed yet is never counted.

A lapse therefore costs at most the partial day it interrupts. For example, 7.5 days after the start the total is 7. A lapse backdated to day 3.7 splits this into segments of 3.7 and 3.8 days, which count 3 days each, so the total becomes 6. The rank stays River, because an unlocked rank is never lost, and the next rank, Great river, is 8 days away.

## Circles and ranks

There are twelve ranks, grouped in five circles. The French name is the one shown in the French interface.

| Circle | Circle name (French)   | Rank | Rank name (French)     | Total clean days |
| ------ | ---------------------- | ---- | ---------------------- | ---------------- |
| I      | Beginnings (Naissance) | 1    | Source (Source)        | 1                |
| I      | Beginnings (Naissance) | 2    | Stream (Ruisseau)      | 3                |
| I      | Beginnings (Naissance) | 3    | River (Rivière)        | 7                |
| II     | Passage (Passage)      | 1    | Great river (Fleuve)   | 14               |
| II     | Passage (Passage)      | 2    | Estuary (Estuaire)     | 30               |
| II     | Passage (Passage)      | 3    | Shore (Rivage)         | 45               |
| III    | Movement (Mouvement)   | 1    | Foam (Écume)           | 60               |
| III    | Movement (Mouvement)   | 2    | Wave (Vague)           | 90               |
| III    | Movement (Mouvement)   | 3    | Swell (Houle)          | 120              |
| IV     | Horizon (Horizon)      | 1    | Tide (Marée)           | 180              |
| IV     | Horizon (Horizon)      | 2    | Open sea (Grand large) | 270              |
| V      | Infinity (Infini)      | 1    | Ocean (Océan)          | 365              |

## Emblems

Each rank has an emblem, a flower of fine lines. The number of petals identifies the circle:

| Circle | Petals |
| ------ | ------ |
| I      | 3      |
| II     | 4      |
| III    | 6      |
| IV     | 8      |
| V      | 12     |

The twist identifies the rank within its circle: the petals of the first rank are almost straight, and those of the last one turn the most. Moving up a rank winds the same flower a little more.

An unlocked emblem has the color of its circle: green for I, violet for II, gold for III, orange for IV and, for V, a violet close to the color of the text. A locked emblem keeps only its first and its last line, in grey: an outline that is still to be filled in. See the [design system](../design/design-system.md#line-drawings).

## Locked ranks

Locked ranks show "???" instead of their name, except the next rank to unlock, which shows its name and the number of clean days it requires.

## Unlocking

The rank unlock screen appears when the user reaches a new rank.

When several ranks unlock while the app is closed, the unlock screen shows the highest one and lists the others below it. It is shown once, not once per rank.

The unlock screen appears on the home screen: when it opens, within the minute a rank is reached, and when the app returns to the foreground. It never covers another screen: a rank reached while the emergency screen or another tab is open is announced on returning home. It never appears during the onboarding, but a journey started in the past shows its unlock screen as soon as the home screen first appears.

A rank is stored as unlocked when its unlock screen opens, so the screen is never shown twice for the same rank. If storing fails, the screen is shown again on the next launch.

The unlock screen shows "Nouveau rang", the emblem, the rank name, the total clean days and one line about the circle: "Le cercle du Mouvement s'ouvre." for the first rank of a circle, "Tu avances dans le cercle du Passage." for the others. "Continuer" returns home, "Voir mes rangs" opens the collection of the ranks.

## Journey tab and collection

The "Parcours" tab ("Journey" in English) shows the current rank with its emblem and circle, the total clean days, a graduated bar toward the next rank and the days left to it, then the last 7 days. Before the first clean day, it shows the first rank, locked, and the time left to it, like home. The rule closes the screen in one line: a lapse never brings the rank down.

"Mes 12 rangs" opens the collection: the twelve ranks by circle, how many are reached in each circle and in all, and the next one with the total it requires.

## After Ocean

Once Ocean is unlocked, every additional 365 total clean days adds a yearly seal to the rank. The rank then reads "Océan, an II" at 730 total clean days, "Océan, an III" at 1095, and so on. The year is shown in Roman numerals on screen and spoken as a number by screen readers, such as "Océan, an 2".

A yearly seal reuses the Ocean emblem, with a small seal mark at its center where it is large, and after the name elsewhere. Between two seals, home and the "Parcours" tab count toward the next one, "Encore 120 jours avant l'an III.", with a bar of the days of the current year. Reaching a new seal shows the rank unlock screen, "Nouveau sceau", violet in both themes, on home, with the same rules as a rank. A seal reached together with Ocean is named on the rank's screen. Like a rank, a seal is never lost, and the rank reminder announces the next one ([0061](../decisions/0061-yearly-seals.md)).

There are no new circles or ranks after Ocean. Progress slows down on purpose, to once a year, because the goal is for the person to need the app less over time.

To watch with testers: the gaps between 180, 270 and 365 days. If they feel too long, an intermediate rank around 225 days may be added.
