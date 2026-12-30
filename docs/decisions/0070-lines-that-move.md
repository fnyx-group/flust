# 0070 Lines that move

## Context

The wave of home was one still image that slid by 12 points and rested after 35 seconds ([0067](0067-line-drawings.md)). It looked still. In the mock-up of the redesign, each line moves on its own, wider and faster, and that is what makes it look alive. 0067 had ruled that out for its cost on a phone, without a measurement.

The breathing flower was one image too: it shrank and turned back in one piece. In the mock-up, its lines grow apart and turn away from one another as it opens, so that the petals open.

"J'ai tenu" closed the urge screen and led back to home at once. In the mock-up, it is answered with a wave that arrives agitated and calms down.

## Decision

### Drawing again, at a low cost

- The path is computed again for each drawing, on the UI thread, in a worklet of `react-native-reanimated`, and handed to `react-native-svg` past React. The two were already among the dependencies, and `react-native-worklets` with them. JavaScript only starts and stops the movement.
- `react-native-svg` fills an image on the processor each time, so `MovingLines` (`src/ui/moving-lines.tsx`) keeps the image cheap. It has two pixels per point at most, and the screen makes it larger. Its lines are a little thinner than one of its pixels: Skia, which draws on Android, follows such a line without filling its outline, which is several times faster. A wider line is drawn twice, half a point apart, from the same path.
- The curves have as few points as they can: one curve between two extremes, and four under a finger, where they bend.
- A drawing comes 30 times a second (`SLOW_DRAWING` in `src/ui/motion.ts`). In between, the quickest points of the wave go by up to a point and a half, and most of the others by much less. The lines of the flower go by less than a point.

### The wave of home

- Four slow periods, of 9, 17, 23 and 31 seconds, move the lines along the curve, spread them and change their height. The movement never comes back to the same place.
- It takes the free height of home, up to the one of the mock-up: 234 points on a screen 390 points wide. Before, it stopped at 155, and left empty space around it. Its highest moments go into the space around its place, 8 points up to the counter and 12 points down to the line over the rows.
- The height is 100 % of the one of the mock-up on a screen of 412 by 915 points, 91 % at 390 by 844, 57 % at 360 by 740, 38 % at 375 by 667 and 37 % at 360 by 640, computed from the layout. The texts and the buttons leave no more on the low ones.
- In a drawing lower than the mock-up, the wave is up to 1.35 times larger than its height alone would make it, except at its highest moments, which already reach the edges. Its crests usually take 86 % of the room there, against 72 % in the mock-up.
- The lines part under a finger, by 36 points at most and a fifth of the height in a low drawing, so that none is pushed out of it. They close in about two seconds without passing their place.
- The view only listens to touches and never asks to answer them: the scroll of home starts on the wave as anywhere else. On Android, the scroll then takes the touch away, and the lines close. On iOS, the scroll may leave the touch to the view inside it: the lines then follow the finger until it is lifted. This has not been tried on an iPhone. The wave has no action, and stays hidden from screen readers.
- What it says does not change: nothing. Its lines still grow denser with the first six ranks, and a lapse does not change its movement.

### The breathing flower

- `petalPath` gives the lines of one petal for a flower more or less open, from 0 to 1, and nothing else: it does not know the rhythm. Another rhythm only needs its phases in `src/domain/urge.ts`. The timing of today, 4, 4 and 6 seconds, does not change.
- One petal is computed, and drawn eight times around the center.
- Its 48 lines are drawn once each, about half as wide as in the mock-up, 0.44 point on most phones, since wider ones cost much more. On their own, they made a flower half as bright as the mock-up, with a moiré as the petals closed.
- So a filled shape lies under them (`petalShape`). Where the lines of the mock-up touch, it is solid, and it is clear at the tips, where the ground shows between them. As the flower closes, the fill covers the whole petal (`petalCover`), as the lines of the mock-up do. The average brightness of the petals is within 7 % of the mock-up, open, half open and closed.
- The lines are a little less sharp against the ground than in the mock-up: the fill keeps about a third of its color between them.
- The first line keeps its size, so the flower opens outward from the disk. Its size, open and closed, and its place on the screen do not change.
- At each phase, and at each return, the flower starts from the time of the text and moves until the end of the phase. Nothing is drawn on the hold, nor while the screen is covered, locked or in the background. With Reduce Motion on, the flower is open and still.

### The calm screen after "J'ai tenu"

- "J'ai tenu" ends the visit as held, as before, and opens a screen (`src/app/held.tsx`) in the place of the urge screen. The visit is saved from the button, whatever happens to the screen that opens. A second tap does nothing, and a back leads home.
- It says "Tu as tenu.", what the person has just said, and "Prends ton temps." It does not say that the urge is over, nor that it went well: flust does not know. It counts nothing and gives no reward.
- The wave takes 6.5 seconds to settle into nearly level lines, then drifts slowly. "Revenir à l'accueil" works from the first frame: nobody has to wait for the wave. With Reduce Motion on, the level lines show at once.
- This wave means something, the opposite of the one of home: it comes after what the person has said, never by itself.
- It runs from one edge of the screen to the other, like the one of home.
- Its lines go fast for the first 5 seconds, which take 60 drawings a second (`FAST_DRAWING`). Their quickest points go by up to 2.7 points between two drawings at the start, and by less than a point from the change to 30 drawings a second.
- It is dark in both themes, like the screen it follows, so that nothing flashes in the evening.

### When a wave rests

- The wave of home goes on by itself for 60 seconds (`WAVE_AWAKE_SECONDS` in `src/ui/wave-motion.ts`) from the moment home comes into view, or from the last touch on it. It then slows down for about seven seconds and rests where it is. A touch on it or a return to home wakes it. The wave of the calm screen follows the same rule, without the touch. The one of "Surfer l'envie" has a longer limit while it is ridden, 5 minutes after the last touch, with the sentences that go by over it ([0074](0074-more-ways-through-an-urge.md)).
- Home is read in a few seconds, so nearly nobody sees it stop. Most phones turn their screen off after 30 seconds or a minute without a touch. The limit is for the others, set to stay on for longer or left on a charger: they would redraw a decoration for as long as they are lit.
- At rest, no frame is asked for.
- It stops at once when its screen is not in view, when the app is locked or in the background, and leaves again from where it was. With Reduce Motion on, it shows one shape, still, and does not answer a finger (`src/features/shared/use-motion.ts`).

## Rejected options

- One image, with a larger slide: the lines stay fixed to one another, which is what looks still.
- Several images that slide apart: gaps open between the groups of lines, as 0067 found.
- `react-native-skia`: it draws on the graphics processor, but it is a large native dependency for two drawings.
- Lines of their true width at the resolution of the screen: about four times the cost, for a difference that is hard to see on lines that move.
- The breathing flower in 36 lines, each drawn twice: at most a fifth brighter than one pass of 48, and still far from the mock-up.
- Its lines at their true width, as filled bands: as bright as the mock-up, for about twice the cost.
- The gestures of `react-native-gesture-handler`: a gesture on the wave would have to be made to agree with the scroll. Listening to touches cannot take one.
- A movement without an end.
- A calm screen that closes by itself: a screen reader or a slow reader would lose it. Or the same words on the urge screen, over the flower and the countdown that go on.
- A wave that always keeps some height free for the line that shows after a lapse: it would be lower every day, for one day.

## Consequences

Measured on a laptop (AMD Ryzen 7 7840U, busy with other work), in Chromium drawing on the processor, which uses the same Skia as Android. The wave of home has 50 lines and its largest size, on a screen 360 points wide, the flower 48 at its largest size, and the wave of the calm screen 42:

| Drawing                                                         | Time for one    |
| --------------------------------------------------------------- | --------------- |
| Wave, true width, 3 pixels per point                            | 7.1 to 8.9 ms   |
| Wave, two thin lines, 2 pixels per point, as in flust           | 1.6 to 2.7 ms   |
| The same wave under a finger                                    | 1.9 to 2.9 ms   |
| The same wave with 25 lines                                     | 0.8 to 1.3 ms   |
| Flower, true width, 3 pixels per point                          | 11.5 to 14.7 ms |
| Flower, thin lines over a fill, 2 pixels per point, as in flust | 4.3 to 7 ms     |
| Flower, thin lines alone                                        | 3.5 to 5.2 ms   |
| Calm screen, true width, 3 pixels per point                     | 5.3 to 6.2 ms   |
| Calm screen, two thin lines, 2 pixels per point, as in flust    | 1.2 to 2 ms     |
| The text of the path, in Node without its JIT compiler          | 0.2 to 0.9 ms   |

- These times count the stroke and its outline, which `react-native-svg` also computes on Android. They leave out what else Android does for each drawing: Reanimated updates the tree of views, `react-native-svg` reads the text of the path in Java and makes a new image, and the image is copied to the screen.
- **Nothing has been measured on a phone.** A phone is expected to take three to eight times longer, so 5 to 23 ms for the wave and 13 to 56 ms for the flower, with a drawing every 33 ms, without what the line above leaves out. On slow phones, the flower may come late. The first 5 seconds of the calm screen need a drawing every 17 ms, for 4 to 16 ms of work: a slow phone skips some. The cost on an iPhone, where Core Graphics draws, is not known. The [manual checklist](../development/manual-checklist.md#line-drawings) has the steps. If the slowest phone is late, the first things to lower are the number of lines and `SLOW_DRAWING`.
- The flower costs the most, and moves for 10 of the 14 seconds of a breath, on a screen that is kept on for 20 minutes at most.
- Home has less empty space than before on a high phone. On the day of a lapse, the wave gets lower to leave room for one more line ([0067](0067-line-drawings.md#update-2026-12-30-the-wave-leaves-room-for-the-line-of-a-lapse)).
- Home draws for longer than before, and with the processor. The battery is on the checklist too.
- The loop of the welcome screen and the flower of a new rank keep the still images of 0067.
- In the tests, the worklets run on the JavaScript thread: `test/worklets-resolver.js` picks the files that Reanimated and Worklets have for that.

## Update 2026-12-30: three rhythms

The rhythm of 4, 4 and 6 seconds gives way to three others, chosen on the urge screen ([0074](0074-more-ways-through-an-urge.md)). They are in `src/domain/breathing.ts`. The drawing did not change: the flower now also rests closed, on the second hold of the square rhythm. With the long exhale and the even rhythm, nothing is held, so the flower moves all the time.

## Update 2026-12-30: the wave of the lock screen

- The lock screen has the wave of home, at 60 percent of its speed, with 32 lines whatever the rank. The ranks are not loaded at a locked launch, and nothing there may say them. It rests after 60 seconds like the others, and stops in the background, as while Android shows its prompt for the code.
- The cover shows the same wave, still. The cover must hide flust at once: its first drawing has no wave, which comes once its place is known, and no frame is asked for.
- The lock screen starts from the shape and the height of the cover, so that nothing jumps when it takes its place. For that, the cover lays out the buttons too, unseen and out of reach.
- Not measured on a phone, like the others. It has fewer lines than the wave of home can have, and nothing else moves on that screen.

## Update 2026-12-30: a flower with full petals

On a phone, the 48 thin lines of the breathing flower flicker as they move: each one is thinner than a pixel, and falls on other pixels at each drawing. The words in the heart were also too close to the lines. The flower changes its drawing, on the urge screen, which was the only one to have it. Its rhythm, its place, what it does with Reduce Motion on and when it stops stay as above.

- Eight rounded full petals, without a line, from `#BEA6FF` near the heart to `#604AB0` at the edge. Each one is turned a little over the next, as before.
- The mock-up fills one outline 27 times for each drawing, from the outside in, each time smaller, lighter and turned back. flust fills it the same way, but only twice: once for the open flower, in 36 fills, and once for the closed one, in 24. These are two still images, as in [0067](0067-line-drawings.md#decision). The native driver turns them, resizes them and blends them (`src/features/emergency/full-petals.tsx`).
- Every flower in between comes out of the two. They have the same outline once at the same size, and `closedShare` says how much of the closed one lies over the open one for the shade to be the one of the mock-up. Compared pixel by pixel with the mock-up in Chromium, the petals differ by 3 levels out of 255 on average, open or half open, and by 1 once closed.
- Another rhythm starts another breath, from a closed flower. The images stay, and the flower closes in 400 ms from where it is, then opens with the new breath. The stored rhythm, which comes a moment after the screen, does the same, so the petals are drawn once for each opening of the screen.
- Two things differ from the mock-up on purpose. It has more fills, since the edges of 27 show as bands when one looks closely. And the outer fills turn back a little less: turned evenly, the light ones stick out of the outline by a point or two on one side of each petal.
- The phase name keeps its size and the seconds go from 52 to 44 points, closer under it. The heart is at least 128 points wide instead of 120. The nearest corner of a word is 12 points away from the petals in English, for "Breathe out", and 23 in French, for "Retiens". They were 4 and 14 points away before. `test/breathing-fit.test.ts` measures every phase, in both languages, at each text size allowed there.
- On the lowest screens, the closed flower is so small that its heart covers the hollows between the petals: only the eight tips show for a moment.

### Its cost

Measured as above, on the same laptop, busy with other work:

| Drawing                                               | Time        | How often                 |
| ----------------------------------------------------- | ----------- | ------------------------- |
| Thin lines over a fill, 2 pixels per point, as before | 4.3 to 7 ms | 30 times a second         |
| The two images of full petals, 3 pixels per point     | 10 to 13 ms | Once, as the screen opens |

- While the flower moves, the graphics processor places two images, and neither JavaScript nor `react-native-svg` has anything to do. It moves at the pace of the screen instead of 30 times a second.
- The two images take about 6 MB at three pixels per point while the screen is open.
- **Nothing has been measured on a phone.** With the same factor as above, the two images take 30 to 100 ms on a phone, once, while the screen opens. The [manual checklist](../development/manual-checklist.md#line-drawings) has the steps.

### Rejected options

- Drawing the petals again 30 times a second, with the 27 fills of the mock-up: that costs nearly as much as the lines.
- One petal with a gradient, drawn eight times: a radial gradient cannot follow petals that turn over one another. Its hollows get dark on both sides, and the flower loses its relief. `react-native-svg` does not move the focus of a gradient on Android either.
- One image only, resized: the light heart of the petals would shrink with it, under the heart, and the closed flower would be dark.

## Update 2026-12-30: the flower of "Prendre un moment"

The same flower is the button that opens the breathing from "Parcours" ([0074](0074-more-ways-through-an-urge.md#update-2026-12-30-a-moment-at-any-time)). The native driver moves its two images there too. It opens and closes a little, between 52 and 92 percent, in turns of 14 seconds. It follows no rhythm. After four turns, a little more than a minute, it rests until the screen comes back into view, like the wave of home. With Reduce Motion on, it stays 80 percent open.

This flower is larger than the one of the urge screen, and so is the one of "Respirer". On a screen 390 points wide, at three pixels per point, each takes between 7 and 8 MB. While "Respirer" is open, both are in memory, about 15 MB in all, and the urge screen opened over it from the icon adds its own. The one under is not taken away: it would have to be drawn again on the way back, and would show late, as the screen over it slides down.
