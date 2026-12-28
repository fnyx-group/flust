# 0061 Yearly seals

## Context

Free soul, at 365 total clean days, is the last of the twelve ranks ([0005](0005-rank-system.md)). Until now, home and the Ranks tab then said "Tous les rangs débloqués" with a full bar, and no rank reminder was planned. [Ranks](../product/ranks.md#after-ocean) planned a yearly seal for V0.3: one more year of Free soul for every 365 more total clean days, without new ranks or circles.

## Decision

- The year of Free soul is the total clean days divided by 365, rounded down: year 1 from 365 days, year 2 from 730, and so on. The first seal is year 2. The rank then reads "Âme libre, an II", with the year in Roman numerals on screen and as a number for screen readers, "Âme libre, an 2".
- From Free soul on, home and the Ranks card count toward the next seal: "An II dans 330 jours", and "An II à 730" under the bar. The bar shows the days of the current year, from 0 to 365, so that it starts again each year rather than staying almost full.
- A seal is announced like a rank ([0015](0015-rank-unlock-announcement.md)): on home, once the support window after a lapse is over, and recorded when its screen opens. What is recorded is the highest year announced, an integer in the `setting` table of the encrypted database, under `announced-seal`. No migration is needed. A backdated lapse can lower the total: the year shown is never below the one recorded, like the rank.
- A seal reached at the same time as Free soul, such as after an onboarding that starts more than two years back, is named on the rank's screen, "Âme libre, an II", and recorded with it. A seal alone opens a lighter screen: the Free soul emblem with the seal mark and no sparks, "Nouveau sceau", the total and "Une année de plus.".
- The seal mark is a small rosette drawn for flust, after the rank name on home, on the Ranks card and in the grid. Screen readers do not read it, since the name says the year.
- The rank reminder, when it is on, is planned for the next seal once every rank is unlocked, with the same rules as for a rank: never in the six hours after a lapse is logged, between 09:00 and 22:00, with the same neutral text.
- The announced seal is in the backup, with the other settings ([0054](0054-encrypted-backup.md)), so that a restore does not announce it a second time. "Tout effacer" erases it with the database. The readable export does not hold it: the journey it holds gives the year.

## Consequences

- Progress after Free soul slows down to once a year, on purpose: the goal is for the person to need the app less over time.
- A deep link to the unlock screen with a seal is checked like one with ranks: a year below 2 or above what the total reaches, a seal with a rank other than Free soul, or anything malformed goes back to home.
- No permission, dependency or new kind of data is added.

## Update

With the redesign "Ondes" ([0067](0067-line-drawings.md)), the screen of a seal alone is violet in both themes. The card of the Ranks tab is gone: the "Parcours" tab shows the seal mark at the center of its large emblem, and says "Encore 330 jours avant l'an II." under the bar of the year. The mark follows the name on home and in the collection only.

## Update, 2026-12-27: shorter texts

The screen of a seal gives the total alone: "Une année de plus." said again what its title says.
