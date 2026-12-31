# 0060 Discreet mode

## Context

V0.3 adds a discreet mode: another icon and name on the home screen, for a person who does not want someone holding or glancing at the phone to see an app about quitting pornography ([Features](../product/features.md#discreet-mode)). Notification texts were already neutral ([0021](0021-local-notifications.md), [0022](0022-reminder-schedule.md)), but the name flust showed on the home screen, in recent apps, in the return reminder and in the filter's VPN session, and the flust symbol was the small icon of every notification.

Android shows the launcher icon and label of the activity or alias the launcher starts, and an app can enable and disable its own components. It reads the name at the top of a notification, the app list of its settings and its VPN screens from the application's label, fixed at install. On recent versions, Android 17 at least, the notification shade also shows the application's icon in place of the small icon. Only system apps may put another name at the top of a notification: `EXTRA_SUBSTITUTE_APP_NAME` is a system API behind the `SUBSTITUTE_NOTIFICATION_APP_NAME` permission. iOS can change the icon of an app with `setAlternateIconName`, tells the person about it in an alert, and never changes the name under it.

## Decision

- Two identities: flust, and a neutral notebook named "Carnet" in French, "Cuaderno" in Spanish, "Notizbuch" in German and "Notebook" elsewhere, in the phone's language. The notebook icon is drawn for flust from simple shapes and imitates no existing app. Its sources are in `assets/discreet`.
- On Android, `MainActivity` loses its launcher entry to two aliases that `plugins/with-discreet-identity.ts` adds in every variant: `DefaultIdentity`, with flust's icon and name and enabled in the manifest, and `DiscreetIdentity`, with the notebook's and disabled. `modules/flust-privacy` enables the chosen one, then disables the other, with `DONT_KILL_APP`, so the app always has a launcher entry. The release check fails on a build whose launcher entries are not these two, the default one enabled.
- On iOS, the notebook is an alternate icon of the asset catalog, set with `setAlternateIconName`.
- The phone is the only record of the choice: which alias is enabled on Android, the alternate icon on iOS. Nothing is added to the database. "Tout effacer" erases the person's data and keeps the icon, as it keeps the Android filter on: the identity of the app is not a record of the journey, and a person who erases everything does not expect the flust icon back on the home screen. A backup does not carry it.
- Notifications read the enabled alias each time they are built. In discreet mode their small icon is the notebook in grey, in place of the flust symbol in the accent. The return reminder no longer names the app, in either mode: "Ton espace est là quand tu veux." The filter's VPN session is named like its notification channel, "Service en arrière-plan", in either mode.
- The screen says what stays visible: on Android, the name flust at the top of notifications, with its icon on recent versions, in the app list of the settings and on the store; on iOS, the name under the icon and at the top of notifications, and the system's alert at each change. It points to the phone's settings for hiding notification previews on the lock screen.
- Inside the app, nothing changes: the lock screen, the About page and every screen keep the flust brand. A person who opens the app sees flust anyway.

## Consequences

- On Android, disabling the alias the app was opened from closes its task. The screen says so before the change, and the person opens the app again from the new icon. The launcher can take a few seconds to show it, and some launchers drop the shortcut from the home screen and keep the app in their list only.
- The task in recent apps goes away with the change, so the old name does not stay there.
- A notification opens the app through the launcher entry that was on when it was built. After a change on Android, the reminders already shown are removed and the filter's notification is built again, so that none opens a disabled entry. The filter's VPN session keeps its name, and the gear of the system's VPN screen its target, until the tunnel is set up again.
- The update that brings the aliases moves the launcher entry from `MainActivity` to `DefaultIdentity`. A launcher may drop the home screen shortcut of the previous version, and keep the app in its list. The manual checklist installs the previous release, then this one, before the release.
- The launcher's name follows the phone's language, which can differ from the app's.
- Android 7.1 and earlier have no adaptive icons: the notebook is then a layered drawable of its background and foreground.
- The development build gets the aliases too, named after its own package, so the mode can be tried there.
- No permission and no dependency are added.

## Update, 2026-12-27: shorter texts

Neither this screen nor the reminders screen says any more that the previews on the lock screen are hidden from the phone's settings. The return reminder now says "Comment tu vas en ce moment ?".

## Update, 2026-12-30: the action of the icon

A long press on the icon offers "Respirer", with a neutral icon ([0073](0073-urge-from-the-icon.md)). On Android it is attached to the launcher entry that is on: a change of identity turns the new entry on, moves the action, then turns the other entry off. An action dragged to the home screen follows too.

## Update, 2026-12-31: fewer words on the screen

The screen no longer lists what changes, since its first line names the home screen and recent apps. The small icon of notifications still changes, without a word about it. What stays visible is still listed.
