# 0074 More ways through an urge

## Context

The urge screen had one way to breathe: 4 seconds in, 4 seconds held, 6 seconds out. Holding the breath is not comfortable for everyone, and a pace that suits one person is too slow or too quick for another. The flower already drew any rhythm, since it only knows how open it is ([0070](0070-lines-that-move.md)).

Breathing is not for everyone either. Some need their eyes and their hands busy, others want to look at the urge itself, or to come back to the room they are in. The countdown lasts 20 minutes, and the screen had nothing else for them.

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
- The breathing does not wait for storage. It starts with the default rhythm, and the stored one replaces it a moment later, while the screen still slides in. Screen readers are told of the rhythm once it is known, so they never hear the wrong one. A choice that cannot be stored applies all the same, until the end of the visit, and nothing is said of it.

### Three exercises

"M'occuper" opens "Fais autre chose un moment", with three exercises inspired by psychology:

- **"Relie l'onde"**, a puzzle. A tap turns a tile, until one wave goes through all of them: 3 by 4 tiles, then 4 by 5, then 5 by 6. It is made from its solution: a way through every tile, from the left side to the right one, is drawn at random, cut into tiles, and the tiles are turned (`src/domain/wave-puzzle.ts`). So each one can be solved, and none is given already solved. No score, no time, no record, and no way to lose.
- **"Surfer l'envie"**: a number from 0 to 10, a wave to follow with the finger while a few calm sentences go by, then a number again. The wave is as high as the number. At the end, flust says the two numbers and nothing more. The same number or a higher one is said as simply as a lower one, without blame.
- **"Reviens ici"**: five things to see, four to touch, three to hear, two to smell, one to taste, with a ring to touch for each. flust does not ask what they are.

They are simple exercises, and flust promises nothing of them: no text calls them a treatment or says what they do to an urge.

- They are reached from the urge screen only, and take the place of the breathing **inside** it: no route, so no link and no notification opens them, and the visit, its clock and the screen kept on ([0068](0068-screen-on-while-breathing.md)) go on by themselves. The countdown stays at the top, "J'ai tenu" and "Parler à quelqu'un" at the bottom, at every step. "J'ai tenu" is the one of the urge screen. "J'ai eu un écart" is only on the breathing, two taps back.
- The back button goes from an exercise to the list, then to the breathing, which starts a new breath. The button and the gesture of Android do the same.
- **Nothing is stored.** Not that an exercise was opened, not a puzzle solved, not even the two numbers of "Surfer l'envie", which live in the memory of the exercise and go with it. They would make a chart of the urges, and someone who knows that a number is kept does not give it in the same way. The backup, the readable export and the statistics know nothing of the exercises. The visit is recorded as before: its start, its end and its outcome.
- No reward, no streak, no sound, no vibration.
- With a screen reader, each tile says its row, its column, its open sides and whether it is joined, then what a turn has changed, and the rule says where the wave comes in and goes out. The puzzle can be finished that way, but it is made for the eyes, and its row in the list says so. The wave of "Surfer l'envie" is only to look at: it says so, and the sentences are read once each. Its slider goes up and down one by one. The rings say whether they were touched.
- The waves and the lines follow the rules of 0070. The wave of "Surfer l'envie" is drawn 30 times a second, 60 under a finger. While it is ridden, it does not rest after 60 seconds: someone who only watches would see it stop while the sentences go on. The two go on together for 5 minutes after the last touch (`RIDE_MINUTES` in `src/domain/urge-rating.ts`), then stop together, until a touch or a return to the screen. At the other steps, the wave rests like the one of home. The tiles and the rings are still images that the native driver turns, enlarges and lights up. With Reduce Motion on, nothing moves by itself.
- The slider is flust's own (`src/ui/number-slider.tsx`), on `react-native-gesture-handler`, which was already in the app: the native sliders cannot be drawn like the rest, and a new library was not worth it. The root view of the gestures is around the exercises only. It holds their scroll too, so that a drag that has started belongs to the slider.

## Rejected options

- A route for each exercise: the visit and its clock would have to be handed from one screen to the next, and a link could open an exercise outside of an urge.
- Keeping the numbers, or the exercises that were opened, to say what helps: that is a file on the urges, and two numbers given minutes apart prove nothing.
- "Une autre" and "Passer" as the main button at the bottom: "J'ai tenu" would move or go away. What moves an exercise on is a smaller button, over it.
- A puzzle that gets harder without end, a time or a number of taps: something to win is something to lose.
- Seconds that the person sets: one more thing to think about at the wrong moment.
- A setting in the settings screen: the choice is made where it is felt.
- Keeping the rhythm of 4, 4 and 6 as a fourth one: "Carrée" already holds, and "Longue expiration" already breathes out for longer.

## Consequences

- The name of the rhythm takes 48 points over the flower. The gaps around the title and the flower give most of it back. On the lowest screens, the flower has its least size, and the plan, the help and the exits still show together ([design system](../design/design-system.md#emergency-screen)).
- "Encore" lasts one second, the shortest movement of the flower. It opens by a fifth in that time, no quicker than on a longer inhale.
- A flust before this one leaves out the rhythm of a newer backup, as any setting it does not know.
- The three quick buttons share a line. On a screen under 360 points wide, "Parler à quelqu'un" takes two lines.

### Cost of the wave of "Surfer l'envie"

- Measured on a laptop (AMD Ryzen 7 7840U, busy with other work), in Node without its JIT compiler: 0.2 ms for the text of the path of 35 lines, and 0.05 ms for the place of the ball.
- Estimated, not measured: drawing it costs about as much as the wave of the calm screen, 1.2 to 2 ms on that laptop ([0070](0070-lines-that-move.md#consequences)), since it has fewer lines and is less high. Under a finger it is drawn twice as often. Someone who only watches has it drawn for 5 minutes, where the wave of home rests after one.
- Nothing has been measured on a phone. The [manual checklist](../development/manual-checklist.md#exercises-of-the-urge-screen) has the steps.

## Update 2026-12-30: a moment at any time

The breathing, the puzzle and the five senses are good outside of an urge too, and the only way to them was to say "J'ai une envie", which records a visit. "Prendre un moment" is now a row of "Parcours", under the ranks and the statistics. It opens a screen with the flower, which starts the breathing, and two tiles, "Relie l'onde" and "Reviens ici".

This decision had refused a route for each exercise, for two reasons. On the urge screen they still hold, and nothing changes there: the exercises stay inside it. Here, neither applies:

- **The visit and its clock would have to be handed from one screen to the next.** There is no visit and no countdown here.
- **A link could open an exercise outside of an urge.** That is now the point of these screens, and still no link opens them. flust registers no link in production, and one that reached it would open home ([0035](0035-no-url-scheme-in-production.md)). A notification opens home or the check-in only, and the action of the icon the urge screen only. A tap in flust is the one way in.

The four routes are `moment`, `moment-breathing`, `moment-puzzle` and `moment-senses`. They are behind the lock and closed until the onboarding ends, like the others.

- **Nothing is recorded**: not that a screen was opened, not for how long, not a puzzle solved. The urges, the statistics, the backup and the export know nothing of them. A test compares every table before and after (`test/take-a-moment.test.tsx`). An error there is recorded like any other, with the name of the route and nothing of what was done.
- The one thing they keep is the rhythm, a setting that they share with the urge screen. Each screen reads it again when it comes back to the front, since the urge screen can open over "Respirer" from the icon. The three rhythms show under the flower, since there is no plan to leave room for.
- The breathing has no countdown, no "J'ai tenu" and no plan. Its title is "Respirer": nothing has to pass.
- The puzzle and the senses are the same components, with "Terminer" in place of "J'ai tenu" and "Parler à quelqu'un". The help is in the settings and on the urge screen.
- "Surfer l'envie" stays on the urge screen: it starts by asking how strong the urge is.
- The phone stays on in the breathing and the two exercises, for 20 minutes at most ([0068](0068-screen-on-while-breathing.md#update-2026-12-30-prendre-un-moment)).
- These screens are dark in both themes, like the urge screen. The petals only have colors for a dark ground, and a light screen between two dark ones would flash.
- No reminder, no count of the times and no reward. No text says what the exercises do to a person.

Rejected: the same screen with a list of rows. It was mostly empty, and nothing invited to start. Opening the urge screen without a visit was rejected too: a screen that records or not, depending on where it was opened from, is easy to break.

## Update 2026-12-30: the wave to ride is made of veils

The wave of "Surfer l'envie" is no longer 35 lines but four veils, in the colors of home. One of them makes the crest, a single swell, and the others stay under it. Its height still follows the number, and the ball rides the crest. It is still drawn 30 times a second, 60 under a finger, and rests as before. Its new speed and its cost are in [0070](0070-lines-that-move.md#update-2026-12-30-veils-of-silk-that-answer-a-tap).
