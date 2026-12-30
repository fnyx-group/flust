# 0068 The screen stays on while breathing

## Context

The breathing guide of the emergency screen is followed with the eyes, without a touch. Most phones turn their screen off after 30 seconds or a minute, in the middle of a breath, and with the lock on, flust may ask to unlock. Someone going through an urge should not have to tap to keep the guide.

## Decision

- While the breathing guide is seen, flust asks the phone not to turn its screen off: `expo-keep-awake`, which sets `FLAG_KEEP_SCREEN_ON` on the window of Android and `isIdleTimerDisabled` on iOS. It is used from `src/features/emergency/keep-screen-on.ts` only, which a lint rule checks.
- The phone gets its own sleep back at the end of the 20 minute countdown, under another screen such as a note or the help, under the lock, in the background, and once the screen is gone, by any way out or an error. The flower goes on after the countdown, but a phone put down would otherwise stay lit for good.
- A phone that refuses keeps its usual sleep, and the breathing goes on. Nothing is said or recorded.
- `expo-keep-awake` 58.0.4 is under the MIT license. It was already in the builds through `expo`, which keeps the screen on in the development build, so the third-party notices do not change. Its manifest asks for no permission: `WAKE_LOCK` stays out of the expected ones ([0030](0030-production-android-permissions.md)).

## Consequences

- The battery drains a little more, for 20 minutes at most for each visit.
- A phone left on the emergency screen stays open and lit for that long: the app lock counts time away from flust, not time without a touch. The button on the side still turns the screen off, and the lock then applies as usual.
- The development build always keeps the screen on, so this is checked on a release build ([manual checklist](../development/manual-checklist.md#screen-on-while-breathing)).

## Update 2026-12-30: the exercises

The exercises take the place of the breathing on the same screen ([0074](0074-more-ways-through-an-urge.md)). The screen stays on for them too, until the end of the same countdown: the senses and the sentences are followed without a touch as well.

## Update 2026-12-30: "Prendre un moment"

The breathing and two exercises can be opened from "Parcours", without an urge and without a countdown ([0074](0074-more-ways-through-an-urge.md#update-2026-12-30-a-moment-at-any-time)). The screen stays on there too, but not without end:

- For 20 minutes from the moment the screen opens, whatever the rhythm chosen meanwhile. This is the limit of the urge screen: one rule for the battery and for a phone left unlocked, and longer than most people breathe in one go. Then the phone sleeps as usual, and the breathing goes on until it does. Opening the screen again starts another 20 minutes.
- "Prendre un moment" itself does not keep the screen on: there is nothing to follow there.
- The urge screen can now open over a breathing that already keeps the screen on, from the icon. Each screen asks under a tag of its own, so that one that lets go never does it for the other.
