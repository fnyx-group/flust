# 0074 More ways through an urge

## Context

The urge screen had one way to breathe: 4 seconds in, 4 seconds held, 6 seconds out. Holding the breath is not comfortable for everyone, and a pace that suits one person is too slow or too quick for another. The flower already drew any rhythm, since it only knows how open it is ([0070](0070-lines-that-move.md)).

## Decision

### Three rhythms

| Name              | Phases                                            |
| ----------------- | ------------------------------------------------- |
| Longue expiration | Inspire 3 s, encore 1 s, expire 6 s               |
| Régulière         | Inspire 5 s, expire 5 s                           |
| Carrée            | Inspire 4 s, retiens 4 s, expire 4 s, retiens 4 s |

- They take the place of the rhythm of 4, 4 and 6 seconds. "Longue expiration" is the default: nothing is held, and the out breath is the longest part.
- The seconds are a choice of flust, for breaths that are slow and easy to follow. flust says nowhere that they come from a study, and claims no effect on the mood or on the urge.
- They are data, in `src/domain/breathing.ts`: for each phase, its seconds and how full the lungs are at its start and at its end. The flower opens as much. A test checks that each phase starts where the last one ended, so that the flower never jumps.

### Choosing one

- The name of the rhythm is under the title, and opens a sheet with the three of them. A tap on one applies it and closes the sheet: someone in an urge has one thing to do.
- A new rhythm starts a new breath, from the first second of its first phase. The breathing has an elapsed clock of its own for that, made with each rhythm: counted on the clock of the screen, a breath would start in the middle of a second, and the words would lag behind the flower. The countdown of the urge stays on the clock of the screen and does not move. The same rhythm, chosen again, goes on.
- The choice is a row of the `setting` table, `breathing-rhythm`, like the theme: encrypted, in the backup and its restore ([0054](0054-encrypted-backup.md)), out of the readable export, and erased with everything else. A missing or unknown value means the default.
- The breathing does not wait for storage. It starts with the default rhythm, and the stored one replaces it a moment later, while the screen still slides in. Screen readers are told of the rhythm once it is known, so they never hear the wrong one. A choice that cannot be stored applies all the same, and nothing is said of it.

## Rejected options

- Seconds that the person sets: one more thing to think about at the wrong moment.
- A setting in the settings screen: the choice is made where it is felt.
- Keeping the rhythm of 4, 4 and 6 as a fourth one: "Carrée" already holds, and "Longue expiration" already breathes out for longer.

## Consequences

- The name of the rhythm takes 48 points over the flower. The gaps around the title and the flower give most of it back. On the lowest screens, the flower has its least size, and the plan, the help and the exits still show together ([design system](../design/design-system.md#emergency-screen)).
- "Encore" lasts one second, the shortest movement of the flower. It opens by a fifth in that time, no quicker than on a longer inhale.
- A flust before this one leaves out the rhythm of a newer backup, as any setting it does not know.
