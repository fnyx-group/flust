# 0071 Blocking apps on the iPhone

Extends [0057](0057-ios-content-filter.md) and [0040](0040-filter-delay.md).

## Context

[0057](0057-ios-content-filter.md) left out the blocking of apps, since flust has no list of apps to block. The person has one: the apps where it starts for them, often social networks. Apple lets an app that has access to Screen Time show a picker of apps, categories and sites, and block what was chosen, with the same authorization as the filter.

Read on developer.apple.com on 2026-12-30:

- [`FamilyActivityPicker`](https://developer.apple.com/documentation/familycontrols/familyactivitypicker) is a SwiftUI view, and gives opaque values. The app never gets the names.
- [`ShieldSettings`](https://developer.apple.com/documentation/managedsettings/shieldsettings) takes at most 50 apps, 50 categories and 50 sites at once. The limit is for the app, not for each of its stores.
- [`ManagedSettingsStore(named:)`](<https://developer.apple.com/documentation/managedsettings/managedsettingsstore/init(named:)>), from iOS 16.0, gives a store with its own settings.
- When the authorization is revoked, the values the picker gave are voided, and the system no longer enforces the restrictions of the app.
- iOS 26.5 adds messages about values that have expired, and `ManagedSettingsStore.refresh(_:)` to renew them. Apple does not say when they expire.

On Apple's forums, developers report values that change for the same app ([758325](https://developer.apple.com/forums/thread/758325), [814571](https://developer.apple.com/forums/thread/814571)). flust has not checked these reports. It therefore never relies on a value staying the same to unblock everything.

Everything used here is available from iOS 16.0, and flust needs 16.4.

## Decision

### What it does

- A row "Apps bloquées" in the settings, under "Filtre", on the iPhone only. Its screen opens Apple's picker, says how many apps, categories and sites are blocked, and says that flust does not know which ones. Apple has a view that shows their names without giving them to the app. It is left out: the picker already shows what is chosen, and that view would be one more native view to maintain.
- What is chosen is blocked at once, until the person removes it. There is no schedule and no screen of our own over a blocked app: both take an extension, and flust ships none. No target, entitlement or permission is added.
- A category is blocked for its apps and for its sites. flust never writes an exception to a category.
- More than 50 of one kind is refused as a whole, in TypeScript and again in Swift: nothing is added, and the screen suggests a category. What waits to be unblocked still counts. When the choice fits by itself and goes over only with what is still blocked, what was taken out of it still becomes a request, and the screen says to add the rest after the wait. A request for everything stays as it is then, with its time.

### The rule of the wait

Adding is immediate. Removing waits 20 minutes, then takes one confirmation within 10 minutes, on the clock of [0040](0040-filter-delay.md). A single choice in the picker can do both:

1. The picker opens on what the person wants: what is blocked, without what they already asked to unblock.
2. On "Terminé", what is new is blocked at once, and nothing is unblocked. What is blocked and no longer chosen becomes the request. A picker that ends as it was opened asks for nothing.
3. A request that gains an item starts its wait again, for all of it. A request that only loses items keeps its time. An empty one ends.
4. Confirming unblocks the items of the request, and nothing else.
5. "Tout débloquer", or a choice left empty, is saved as "everything" and not as a list, so it works even if Apple changes the values. It would take what is added meanwhile too: an addition therefore starts its wait again, and flust saves that before it adds anything.

6. The same for an item that a request is about and that is added again, as when it was unblocked without flust hearing of it.

There is one request, held in one place that every screen reads, with the code of the filter's ([0040](0040-filter-delay.md#update-2026-12-30-one-request-for-every-screen)). A tap on a reminder opens another home over the screen, which stays mounted, and the settings can then open a second one. With a request in each screen, the covered one would go on with the time of before an addition, and save it over the new one. Before anything is unblocked, flust also reads the saved request again, in the turn of the change: another request, or a wait that is not over, unblocks nothing.

So each item waits its own 20 minutes at least, whatever the choices made meanwhile, on any number of screens, and wherever flust is closed in between. Two waits, one for each choice, would be more exact, for a screen that is harder to understand. A test runs random series of choices, waits and confirmations against a plain account of when each item was asked to go (`src/domain/app-blocks.test.ts`).

In Swift, adding and removing are two functions, and adding cannot remove. Adding always writes, even what is held already: after the access was removed and given back, Apple may give back values equal to the void ones, and skipping them would leave them void. When the store does not read back what was written, what was there before is put back, never cleared.

flust says that something is unblocked only once it reads it. An empty reading without a confirmed access proves nothing: the request stays, and the screen says that flust cannot confirm it.

### Values that change

flust compares Apple's values. When the store no longer holds one of those a request is about, nothing is unblocked. The request ends, and the screen says that flust no longer finds this choice and cannot unblock it, that nothing was unblocked, and that everything can be unblocked instead. When the values went with the confirmation of that same request, and Screen Time only answered late, it ends without a word. If flust is closed before it reads them, the next launch says the first message all the same.

In Swift, a value that Apple's own comparison finds equal to one that the picker was opened with keeps the same text, and a selection that the person did not touch gives back exactly what the picker was opened with, even if the picker could not show it. So values that are only written differently start no request. The picker is not opened with what waits to be unblocked, nor with what is void: chosen again and written differently, such a value would count as a new one, and the old one would still wait or stay. Another case remains: if the picker itself exchanges a value for another that Apple does not call equal, flust sees one item added and one taken out, and starts a request that the person did not make. It adds a block and removes none. Cancelled, it leaves both. Confirmed after the wait, it removes the old value only.

### Two stores

The blocks have a named store of their own, `blocked-apps`, with their own actor in Swift, their own turn for the calls, their own settings in the database and their own request. Only the authorization is shared. Turning one off never touches the other, and both can wait at the same time. The rules of 0057 on what flust can confirm apply to both, from the same code (`src/features/filter/screen-time-keeper.ts`).

### Where the choice is kept

Only in Apple's store. A copy in the database could differ from what is really blocked, and could not be used again after the access is removed, since its values are then void. The encrypted database keeps:

- `blocks-wanted`: whether something should be blocked, to say when it no longer is;
- `blocks-voided`: once the access was seen as removed, the opaque values chosen since, for as long as the store also holds older ones;
- `blocks-request`: while a request waits, its clocks and the opaque values it would unblock, or "everything". They go with the request.

A backup holds none of the three. A restore keeps `blocks-voided` from the data in use, since Apple's store stays on the phone.

### When something goes wrong

- Access removed: the screen says that blocking does not work, and offers to give the access again. Once it is back, the values may be void even if the store still holds them. The screen then never says that blocking is on. It asks to choose again, and the picker opens with nothing chosen. What was held before stays until the wait is over, since it may still block. Until then, the screen says that a part of the choice may not block. One reading that says denied is enough while the person chooses or checks the access. Otherwise flust waits to be sure, as for the filter.
- Gone from Screen Time with the access given: the screen says so, and offers to choose again or to stop. Stopping is immediate, since there is nothing left to unblock. It writes nothing to Apple's store, and what turns out to be there counts as wanted again.
- Access that flust cannot confirm, no answer, or a removal that does not read back: as for the filter.
- The access is asked for only when it does not read as approved, so the choice can change with no network. While Apple's dialog has no answer, a request can still be made or confirmed: the wish to choose is then taken back, as when the person leaves the screen.
- A call about the blocked apps that hangs does not stop the filter from being turned on.
- Erasing everything clears both stores, each whatever happens to the other. If one is left, one screen speaks for both. Since then, a third store follows the same rule ([0077](0077-keep-apps-on-iphone.md)).
- After a restore on the same iPhone, the blocks stay and take the wait, and a request that was waiting is dropped. On another iPhone, nothing is blocked and the choice has to be made again. The screen says so in advance.
- When flust locks, it closes the picker, as it does for the file dialogs ([0023](0023-app-lock.md#update-2026-12-25-the-file-dialogs-of-ios-close-with-the-lock)), and nothing changes.

### What the person is told

That it is a brake for hard moments, that it can be removed in Settings with no wait, that flust only sees it when it next opens, and that blocking the Instagram app may not block Instagram in Safari, whose site can be chosen too.

### Rejected

- One store for the filter and the apps: clearing or losing one would touch the other.
- Unblocking at once what was added a moment ago, for a mistake: a way around the wait for anyone who removes and adds again.
- A chip on home when blocking stops: home already has the one of the filter. To look at again with use.

## Consequences

- If the access is removed and given back while flust is closed, flust sees nothing of it and says that blocking is on, even if Apple voided the values.
- If the picker drops an app when its category is chosen, a request to unblock that app starts. Confirmed, it changes nothing for the person if the category covers the app. Cancelled, it changes nothing at all.
- Just after the access is removed in Settings, it may still read as approved. flust then opens the picker without asking for the access, and what the store does with the choice is Apple's: to check on an iPhone.
- After an erase that could not clear the store, flust no longer knows that the access was removed before it, unless the access still reads as denied.
- A cancel is lost if flust is closed before a slow storage has written it. The request then comes back at the next launch, with the time that really passed since it was made.
- The new wait is saved before Apple applies an addition, so that flust can be closed in between. If Apple is slow, what was added blocks a few seconds less than 20 minutes before it can go.
- flust neither listens to the messages of iOS 26.5 about expired values nor calls `refresh(_:)`. To look at again once an iPhone has shown a value that expires.
- No iPhone has run this yet. The [manual checklist](../development/manual-checklist.md#ios) lists what to check: the look of Apple's screen over a blocked app, what becomes of the blocks when the access is removed and given back, whether the values stay the same from one opening of the picker to the next, and whether the sites chosen count with the 45 names of the filter.

## Update, 2026-12-31: fewer words on the screen

The screen shows what can be chosen and the 20 minute wait. That blocking can be removed in Settings with no wait, that a site is apart from its app and that a backup does not keep the choice are said behind "Learn more". The comparison with a brake is gone.
