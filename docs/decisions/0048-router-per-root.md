# 0048 Router of each root instead of the global router

## Context

A field build crashed on a Xiaomi Poco F4 when the person tapped the streak counter: `Error: The imperative router is unavailable before the first render has finished.`, thrown from `router.navigate('/ranks')`. The same crash came back on the emulator by changing the font size while flust was open, then tapping the counter.

expo-router exports a global `router`. Each navigation container binds it to its own routing queue when it mounts, and on unmount puts back a version that throws, whether or not another container is mounted. `fontScale` and `densityDpi` are not in the activity's `configChanges`, so Android recreates the activity when the font size or the display size changes. The new React root mounts before the old one unmounts, and from then on every call to the global router throws: a tap on the counter, a notification tap, the held navigation after the unlock, the rank unlock screen.

`useRouter()` enqueues into the routing queue of the root it is rendered in, which never depends on another root.

## Decision

- flust navigates only with `useRouter()`. Code outside a component receives the router from the component that calls it.
- The screens take `useRouter()` from `src/features/navigation/use-router.ts`. It is the one of expo-router, but `push`, `replace` and `back` do nothing once the screen has asked to leave, or is under another one: a double tap opened a screen twice, two lapse screens could log two lapses, and a double tap on back closed the screen under it too. The close that follows a save always goes through (`afterSave`). ESLint refuses the other one, except in the three hooks that navigate from an effect: a new rank, a notification tap, and what opens after the lock or from the icon ([0073](0073-urge-from-the-icon.md)).
- Back buttons go through `useGoBack(fallback)`, which reads `useCanGoBack()`. The navigation reference behind `router.canGoBack()` is shared by every root, and the old root sets it to null as it unmounts, so after a recreation it would always answer that there is nothing to go back to.
- ESLint refuses `import { router } from 'expo-router'` and a namespace import of expo-router in every layer, and `canGoBack`, `canDismiss` and `setParams` on the router, which read the shared navigation reference.
- `src/features/home/streak-counter.test.tsx` mounts two roots, unmounts the first and taps the counter in the second, which threw with the global router. `src/features/navigation/recreation.test.tsx` does the same for a notification tap, the navigation held during the lock and a rank unlock.
- Only the root mounted last takes a notification tap or the navigation held during the lock (`useCurrentRoot`). The tap listeners and the held route are module state shared by both roots, and a route taken by the root that is unmounting would be lost with it.
- The activity keeps being recreated on a font or display size change, as Android does by default: handling those changes in place would leave React Native's text and layout sizes to update by themselves, which it does not promise.

## Consequences

- Hooks that navigate from an effect list the router among their dependencies. Its identity changes only when the root's transition mode changes, which flust never does.
- `@testing-library/react-native` is a development dependency, for `expo-router/testing-library`.

## Update, 2026-12-28: a late tap does nothing

The guard above is for two taps that come before anything is drawn. A second tap 200 ms after the first found the next thing already there: "Plus tard" then "Commencer" started a journey at a date nobody chose, a double tap on "Retirer cette raison" went through the sheet that asks, one on the way back closed two screens, and one on "J'ai eu un écart" saved it.

Everything that is pressed is the `Pressable` of `src/ui/pressable.tsx`. For 400 ms after something has come, a touch that begins on it presses nothing, and it does not look pressed. ESLint refuses the one of React Native, but in that file and in the tab bar, which stays in place and never waits. `src/ui/late-taps.ts` keeps the time. The root stack tells it of each screen that opens or is uncovered, whatever closed the other one, with its `focus` event. The sheets tell it as they open and close, and so do the steps of the onboarding and what closes by itself on a screen. A row of home that opens a tab tells it too.

- 400 ms is longer than a double tap, and shorter than the time to read what has come and aim at it. A help number answers 400 ms after its screen shows.
- Only the press waits. A scroll or a field that a touch begins on is free at once, and so is Android's back. A view around the app that took the touches would have been simpler, but React Native keeps a touch taken by a view from everything under it, scrolls included.
- The switches are pressed like the rest, and wait: a late tap could turn a protection off.
- TalkBack presses a control without a touch, so nothing holds it back. VoiceOver presses with a touch, as a finger does, and has the same 400 ms.
- What changes in place, without a new screen or a sheet, calls `useIgnoreLateTaps`, or `ignoreLateTaps` as it closes.
- Since 2027-01-01, a control that comes alone and moves nothing else that is pressed has `comesAlone` instead: it waits, and the rest of the screen answers. The button to write to the trusted person on the urge screen is the only one ([0075](0075-trusted-person.md#update-2027-01-01-on-the-urge-screen)).
- `useDeliberate` stays where a tap erases or leaves safe mode: it waits a second, and again after each tap.
