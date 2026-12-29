# 0027 Offline help resources

## Context

The emergency screen helps with urges, not with dark thoughts, and the low mood card could only name "the emergency number where you are" ([0018](0018-daily-check-in.md)). People need a crisis line and the emergency numbers of their country, available at any time, without flust going online ([0006](0006-no-network-access.md)). A wrong or outdated number is worse than none, and many French-speaking users live outside France.

## Decision

- A small list is bundled in `src/domain/help-resources.ts`: France (3114, 15, 112, and 114 by text message), Belgium (0800 32 123, 1813, 112, 101), Switzerland (La Main Tendue 143, 144, 117, 112), Canada (988 by call or text, and 911 where available, with the advice to dial the local police or emergency number where it is not, since the CRTC states 911 reaches almost all subscribers but not places such as Nunavut), the United States (988 by call or text, 911), the United Kingdom (Samaritans 116 123, 999, 112) and Ireland (Samaritans 116 123, 112, 999). Any other region gets 112 and a link to findahelpline.com. When the device is set to a member of the European Union that is not in the list, 112 is named as the official number. Otherwise, including when someone whose device is set to a listed country picks another country, the screen says to dial the local number if 112 does not connect.
- A country is listed only when every one of its numbers is confirmed by an official page.
- Each entry keeps the official pages that state it, at least one, and the day they were checked. A unit test fails once a check is older than 400 days, so the list is reviewed every year.
- The list follows the device region (`regionCode` from `expo-localization`), not the language: a French speaker in Canada sees the Canadian numbers, in French. The French overseas departments use the French numbers that an official page confirms there: 3114, since 3114.fr says it answers in mainland France and overseas, and 112, which holds everywhere in the European Union. 15 and 114 are confirmed by the health ministry's emergency page for Guadeloupe, Martinique, Guyane and La Réunion; none was found for Mayotte, so Mayotte shows 3114 and 112 only. Saint-Martin, part of the European Union under its own region code, gets 112 as the official number. A "Country" row shows another country's numbers. The choice is not stored.
- Calls and texts open the phone's own apps through `Linking.openURL` with `tel:` and `sms:`. There is no `canOpenURL`, no `LSApplicationQueriesSchemes`, no package visibility query and no `CALL_PHONE` permission: the phone app opens with the number filled in, and nothing is dialed without the person. A failure shows the number to dial by hand.
- The findahelpline.com link carries no country or other parameter, and opens outside flust like the About links.
- Help is reached from a settings row, from a line at the bottom of the emergency screen and from the low mood card. Not from the lapse screen: a lapse is not a crisis. Opening help is never recorded.
- From the emergency screen, help opens over it, so the visit and the countdown keep running underneath.
- Returning from a call follows the chosen lock delay. The phone app is not a system screen flust shows for itself, so it gets no grace.

## Consequences

- The help numbers work offline and reveal nothing to anyone.
- CI fails 400 days after a check, even without a code change, until the entries are checked again. This is intended.
- Numbers only change with a store release.
- The device region can be missing or differ from where the person is. The fallback and the country row cover both.
- The last consequence of [0018](0018-daily-check-in.md), a card without country-specific numbers, no longer holds: the card opens the help screen.
- The full list by country stays planned for V0.3.

## Update, 2026-12-14: more countries

- Ten countries are added, each from the page of the service itself or of a state or the European Union:
  - Luxembourg: SOS Détresse 45 45 45 and 112.
  - Monaco: 18 and 112 for the fire service, 17 for the police, from MonacoSanté. No official page was found for a listening line.
  - Germany: TelefonSeelsorge 0800 111 0 111, which also names 0800 111 0 222 and 116 123, and 112.
  - Spain: Línea 024 and 112.
  - Italy: Telefono Amico Italia 02 2327 2327 and 112. Its page gives the hours, not the cost of the call.
  - Netherlands: 113 Zelfmoordpreventie, reachable from the Netherlands only, and 112.
  - Portugal: 112 only. The page of the national suicide prevention line, 1411, gives neither its hours nor its cost.
  - Mexico: Línea de la Vida 800 911 2000 and 911.
  - Brazil: CVV 188 and SAMU 192.
  - Colombia: Línea 106 and 123.
- Several countries were looked at and left to "Another country", with 112 and findahelpline.com, because no official page of the country itself could be read for their numbers:
  - Morocco, Algeria, Tunisia, Senegal, Côte d'Ivoire and Haiti. Their numbers are only given by foreign governments' travel advice, which do not all agree.
  - Chile, Peru and Argentina. Their health ministries' pages could not be read, or give no national number.
- A listening line is listed only when its own page gives its number and its hours. The text says only what that page states: the hours, and the cost, anonymity or language when the page says so.
- The country picker sorts the countries by their name in the app's language, with "Another country" last.
- Each entry keeps its own check date, so later additions do not reset the review of the older ones.

## Update, 2026-12-28: help without unlocking

The numbers were behind the lock, and out of reach when flust failed: a phone whose face is not recognized, a wait of an hour between attempts or a database that does not open kept them from someone who had come for them.

- "Besoin d'aide ?" is now on the lock screen, on the message of a screen or of an app that failed, in safe mode, and on the screens for storage that does not open and an erase that did not finish. It is the same help, in the place of the screen, and going back returns to it. Nothing on it leads into flust: it does not use the router.
- The country is the one of the phone's region setting, as everywhere else, and the person can choose another for the time the help is open. No stored data is read, and flust stores no country, so there is none to show. A phone that does not say its region gets "Another country", with 112.
- The language is the one in use. Before storage opens that is the phone's, since the language chosen in flust is in the encrypted settings.
- If the help itself fails to draw, because of the translations or the dates of the phone for instance, a bare list takes its place, with the texts read straight from their files. Without the app's fonts, the phone's own are used.
- In discreet mode nothing changes: the lock screen has the name of flust, and the numbers say nothing of what it is for.
- Not on the lapse screen, as before, nor on a message that tells of no failure of flust.
