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

## Update, 2026-12-31: Austria, Argentina, Chile and Peru

- Four countries are added:
  - Austria: TelefonSeelsorge 142, 112, and 144 for an ambulance.
  - Argentina: the national line for mental health crises, 0800 999 0091, and 911, which the government's page names the national emergency center, for an ambulance or the police. The law only invites each province to join 911, and Santa Fe counted 90 % of its own covered in August 2026, so the text says that it does not work everywhere and to dial the local number where it does not. No current list of the provinces without it was found. Two numbers of the same page are left out: 107, given for the city and part of the province of Buenos Aires only, and 135, the suicide prevention line, since no official page read says where and when it answers.
  - Chile: the suicide prevention line, *4141, 131 for an ambulance and 133 for the police.
  - Peru: Línea 113, whose option 5 is the psychological support, 106 for the SAMU and 105 for the police. The text of 106 says that it is not in every region: the article read counts 23. Andina announces one number, 911, in the place of 105 and 106, tested in Lima since May 2026: these two entries are to be checked again before the yearly review.
- The sites of the health ministries of Chile and Peru refuse automated reading, so their own pages were not read. Their numbers come from other official pages: Chile Crece Contigo, the national youth institute, the labor safety institute, the library of the Congress and the tourism site for Chile, and Andina, the state's news agency, for Peru. This widens the rule of 2026-12-14 for these two lines: a page of the state may stand for the line's own page. The yearly review starts with the ministries' pages.
- *4141 has no button. Apple's documentation says that the Phone app does not dial a link with a star, and flust could not tell that nothing happened. The row says to dial it by hand, on Android too, so that the help is the same on both. No page read says that the line answers without the star, or from a landline, so the text says to dial it from a mobile phone. Salud Responde, 600 360 7777, would have a button, and the labor safety institute says that it helps in a crisis day and night, but no official page read gives the cost of the call: it is left for the next review.
- A number like this one is an entry without an action. It is a text on the screen, read by a screen reader with the star as a word, and not a button.
