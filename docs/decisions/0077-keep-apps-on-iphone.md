# 0077 Keeping apps from being deleted on the iPhone

Extends [0057](0057-ios-content-filter.md) and [0040](0040-filter-delay.md).

## Context

Deleting flust, or deleting an app to install it again without its limits, takes a few seconds in a hard moment. [0057](0057-ios-content-filter.md) left this out of 1.0. The owner now wants it as an option, off at first, that lets the urge pass and traps nobody.

Read on 2 January 2027:

- [`denyAppRemoval`](https://developer.apple.com/documentation/managedsettings/applicationsettings/denyappremoval-swift.property), from iOS 15, is "A Boolean value that indicates whether to prevent the user from removing applications." It is for all of them: there is none for one app.
- Apple's engineers say that it needs the authorization of Screen Time ([729637](https://developer.apple.com/forums/thread/729637)), and that it "isn't guaranteed to prevent your app from being deleted with `.individual` authorization, since `.individual` authorizations can be revoked at any time via Settings" ([729717](https://developer.apple.com/forums/thread/729717)). In that thread, one developer says that it works with that authorization, and another that it does not.
- A developer reports that `clearAllSettings()` sometimes leaves a block in place until the iPhone restarts ([744157](https://developer.apple.com/forums/thread/744157)). flust has not checked it.
- In [818905](https://developer.apple.com/forums/thread/818905), of March 2026, a developer writes that "according to reports from our users" the setting seems "to be stuck in the enabled state even after turning them off or removing screen time permissions and uninstalling the app that configured them", along with the one that blocks installing apps. They add "We haven't been able to replicate it yet" and "So far it seems like the only way is to reset the affected device." Nobody has answered, Apple included. flust has not checked it.

## Decision

- A switch "Empêcher de supprimer des apps" on the iPhone's filter screen, under the one of the filter. It is off at first, and no other screen or step offers it. Its line says that it covers every app, flust too.
- Turning it on is immediate. Turning it off waits 20 minutes, then takes one confirmation within 10 minutes, with the request and the clock of [0040](0040-filter-delay.md).
- It uses the access to Screen Time that flust already asks for, after a tap. No permission, entitlement, target or extension is added.
- It has a named store of its own, `kept-apps`, its own actor in Swift, its own turn for the calls, and its own settings in the encrypted database, `kept-apps-wanted` and `kept-apps-request`. The filter, the blocked apps and this setting never turn one another on or off.
- The rules of 0057 on what flust can confirm apply as they are, from the same code: `screen-time-keeper.ts`, and `screen-time-switch.ts` for what it shares with the filter alone. One differs, below: what was turned off never counts again as wanted.

### Turning it off

flust writes nil, clears the store, then reads it again. It says that the setting is off only once it has read it. When the store still holds it, the switch stays on, the screen says that it could not be turned off, and "Réessayer" tries again at once.

A confirmed turning off is saved, and the request is over even when Screen Time does not answer: there is nothing left to cancel. From then on the person can only finish turning it off, and can turn it on again at once after that. They have waited and confirmed, so no failure asks them for another 20 minutes, and the setting never comes back on by itself. Only an erase or a restore forgets that it was turned off: if the store still holds it then, it counts as on and takes the wait. The filter and the blocked apps, left in Screen Time without the access, do count again once it is back ([0057](0057-ios-content-filter.md)): they are a protection, and this one holds every app of the iPhone. So, while "off" is saved:

- the store is cleared again each time flust reads it, as long as it still holds the setting and the access is given: at a launch, when the filter screen opens or comes back in front, and once the filter or the blocked apps have asked for the access,
- when the access is gone, the screen says so and offers to give it again, which finishes the turning off,
- at each launch, the store is cleared once more without a word, whatever it reads, because of the reports above. Just after a launch, the access may not read as given yet, and the store may not follow: until it does, flust clears again each time it reads. Nothing shows that this would be enough. On an iPhone where the setting was never used, flust goes on touching nothing at launch.

When flust cannot read what was saved, it says that it does not know, and changes nothing.

Erasing everything turns it off at once, as it does for the filter. If it is left, the screen that speaks for the filter and the blocked apps says it too. A backup does not hold it. After a restore on the same iPhone it stays on, and turning it off takes a new wait.

### Two waits on one screen

Both can wait at the same time. The filter keeps the title, the countdown at the top and the buttons at the bottom. All that this setting has to say is in its own row, under its switch: its state when something is wrong, its countdown and its buttons. In the row, "Confirmer" comes under "Annuler la demande", so that a tap as the wait ends still cancels. Screen readers hear the name of the setting as the hint of its two buttons.

While one of the two asks for the access, the other cannot be turned on: Apple has one dialog for both. Turning this setting off and confirming it stay possible, and so do reading again and finishing a turning off, which open nothing over the dialog. Leaving the screen takes back a wish that Apple has not answered, a second after it was made at the earliest.

Giving the access from this row can bring back a filter that was turned off without it, by the rule of 0057. The row says it first: "Le filtre peut revenir si tu redonnes à flust l'accès à Temps d'écran." The filter is then read again at once, so that the top of the screen says what it does.

### What the person is told

Behind "En savoir plus": the 20 minutes and the 10 minutes, and that the access can be removed in Settings with no wait. The text says only that flust then no longer asks the iPhone to keep apps, not that they can be deleted again: that is the remedy reported above as not always working.

### Rejected

- Android. Google Play's [policy on malware](https://support.google.com/googleplay/android-developer/answer/9888380) says "Don't write code that prevents a user's app from being uninstalled" and "Don't use device admin features to block uninstallation".
- Keeping only flust from being deleted: Apple has no such setting.
- Turning it on with the filter: someone who wants a filter has not asked to lose the deletion of every app.
- A row in the settings with its own screen, as for the blocked apps: those need a picker and numbers, and this is one switch. Beside the filter's, it is found where the same wait is already explained.
- The store of the filter or of the blocked apps: clearing one would touch the other.

## Consequences

- It is a brake, not a lock: the access can be removed in Settings at any time.
- If the reports above are right, an iPhone could go on refusing to delete apps while flust reads the setting as off. flust could not see it. The report in 818905 knows of no remedy but to reset the iPhone. Clearing again at each launch costs nothing and may not help. So no public release for the iPhone has the switch before the checks below have passed on one ([Release](../development/release.md)).
- If flust is removed while the setting is on, whether the system drops it is not known either.
- No iPhone has run this yet, and no simulator. The [manual checklist](../development/manual-checklist.md#ios) lists what to check.
