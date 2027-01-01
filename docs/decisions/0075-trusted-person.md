# 0075 A trusted person

## Context

The help gives the numbers of professionals ([0027](0027-offline-help-resources.md)). In a hard moment, many people would rather hear someone they know, and finding a name in a list, then the words, is a lot to ask at that time. flust had no name and no number of anyone. Keeping them is new personal data, about someone who has not chosen flust.

## Decision

The person can keep one trusted person: a first name, a number, and a text of their own if they want one. The help then opens a message to them, or a call, in one tap. The person sends or calls: flust does neither.

### What is kept, and where

- One row of the `setting` table, `trusted-person`, in the encrypted database ([0011](0011-encrypted-sqlite-storage.md)). It holds the name, the number as it was typed, and the text when it is not the one of flust. The schema does not change, so there is no migration.
- It is in the encrypted backup and its restore ([0054](0054-encrypted-backup.md#update-2026-12-30-the-trusted-person)). It is not in the readable export, which leaves the settings out ([0055](0055-readable-export.md)).
- The three fields are typed. flust asks for no access to the contacts and has no contact picker. The fields refuse autofill, and ask the keyboard not to learn, where that exists ([0036](0036-keyboard-learning.md)).
- "Retirer cette personne" deletes the row, and erasing everything deletes it with the rest.
- What is read back is checked like what is typed. A row that cannot be read, or whose number could not have been typed, is nobody to reach. The screen of the person says that something is kept that flust cannot read, and offers to remove it. A restore leaves such a row out. Stricter rules for the number, later, would therefore make a restore drop a person who was valid before: such a change must handle them. A backup made by someone else can therefore not put a code such as `**21*...#` behind the button.

### Where the name and the number can go

- To the app that opens the link, once the person has tapped: the messages app gets the number and the text, the phone app gets the number. On Android, that is the app chosen by default, or the one picked in the system's list, and it can learn that flust opened it. From there on they are ordinary messages and calls: a draft, the message and the call log stay on the phone, and with the operator. The screen of the person says so, once.
- To the file of the encrypted backup, where the person saves it.
- Nowhere else. A link that does not open fails with an error whose message holds the link, so that error is dropped and never reaches the error log. The line that gives the number then is read aloud only once flust is unlocked. The reminders do not know the person, and the app switcher and screenshots are covered as for every screen ([0025](0025-screen-privacy.md)). flust gives nothing to the search or the shortcuts of the system but "Respirer" ([0073](0073-urge-from-the-icon.md)).

### The links

- A call is `tel:` and the digits, with the `+` of a country code. It opens the phone app on the number. On an iPhone, the system asks before it calls.
- A message is `sms:`, the digits, then `?body=` on Android, as in [RFC 5724](https://www.rfc-editor.org/rfc/rfc5724), and `&body=` on iOS. The text is escaped as UTF-8, spaces as `%20`.
- Apple documents only the number in an `sms:` link, and says that it must not hold a text. `&body=` is what libraries report to work since iOS 8, and nothing promises it. flust has not been tried with it on an iPhone yet. If iOS stops reading it, Messages opens without the text or does not open, and the person writes it. It has to be looked at on an iPhone for each large version of iOS ([Manual checklist](../development/manual-checklist.md#ios)).
- The messages app of Android's open source project decodes the link twice. It cuts the text at `&`, turns `+` into a space, and can fail on `%`. flust refuses these three signs in the text, on both systems since a backup goes from one to the other, and says which ones. The text of flust has none.
- The links open as those of the help numbers do. flust does not ask first whether an app can open them, which would need a declaration of package visibility on Android: it tries, and says what to do when nothing opens. No permission and no dependency is added.

### The number

- Spaces, dots, dashes, slashes, brackets, and a `+` or `00` at the start are accepted. The number is shown as it was typed. Only the signs that nobody sees, which come with a copied number, are left out.
- Refused, with the reason: letters, `*` and `#`, fewer than 5 digits, or 7 with a country code, and more than 15.
- A 0 after the code of a country that drops it, as in `+33 06` or `+33 (0)6`, is refused too, and the person removes it. Italy and Côte d'Ivoire keep that 0, so the rule names its codes: France (33), Réunion (262), Guadeloupe (590), French Guiana (594), Martinique (596), the Netherlands (31), Belgium (32), Switzerland (41), the United Kingdom (44), Germany (49), Ireland (353), Morocco (212) and Algeria (213). A 0 after another code is accepted as typed.
- The sources: the [dialling procedures of the ITU](https://www.itu.int/dms_pub/itu-t/opb/sp/T-SP-E.164C-2011-PDF-E.pdf) of December 2011 give 0 as the national prefix of the countries above, and say that it must not be dialed from abroad. They give none for the overseas departments, whose national numbers do start with a 0: the French regulator sets the numbers dialed from abroad as the code and nine digits without it ([decision 00-536](https://www.arcep.fr/uploads/tx_gsavis/00-536.pdf)), and none of the numbers it declared to the ITU in December 2025 for [Martinique](https://www.itu.int/dms_pub/itu-t/oth/02/02/T02020000860005PDFE.pdf), [Guadeloupe](https://www.itu.int/dms_pub/itu-t/oth/02/02/T02020000580005PDFE.pdf) and [French Guiana](https://www.itu.int/dms_pub/itu-t/oth/02/02/T020200004C0005PDFE.pdf) starts with a 0.
- A 0 in brackets after any other code, as in `+39 (0)6`, is refused without saying whether to keep it: flust does not know, and a wrong hint would lead to a wrong number. The line asks for the number as it is dialed from abroad.
- A number of the help is refused, as the service writes it or after the code of its country: a professional line or an emergency number stays in its place, under its own name.
- flust cannot know that a number is the right one. The person sees it in the messages app or the phone app before anything leaves.

### Where the person is reached

- In the help inside flust, "Ta personne de confiance" comes after the listening lines and before the emergency numbers, or after the emergency numbers in a country without a listening line. The professionals come first: the button that opens the help from the urge screen speaks of dark thoughts, which nobody should have to carry for a friend.
- So the person is two taps from the exercises of the urge screen, through the button that was there, and from the low mood card and the settings. The urge screen itself has shown them since the [update of 2027-01-01](#update-2027-01-01-on-the-urge-screen).
- Not on the lock screen, nor on the screens of a failure: the help shown there reads no stored data and is open to anyone who holds the phone. `HelpScreen`, which only the route behind the lock shows, is the only help that reads the person. The settings, the screen of the person and the urge screen read them too, behind the same lock.
- The row of the settings says "Ajoutée", never the first name: the settings are often open in front of others.
- The lapse screen still shows no help: a lapse is not a crisis ([0027](0027-offline-help-resources.md)).
- Someone who has added nobody sees one plain button, at the end of the help. While storage has not answered, or when it cannot be read, the numbers show alone.

### The text

- "Salut, tu as un moment ? J'aimerais te parler." It names neither flust nor the reason. It follows the language of the app until the person writes their own.
- At most 200 characters, on one line. Ordinary spaces take the place of the narrow ones, which would make a text message count double.

## Rejected options

- The contact picker of the system: easier than typing, but one more screen of the system that ties flust to a contact.
- Sending the message from flust: it needs a permission on Android, does not exist on iOS, and takes the last word away from the person.
- Several people: choosing one is one more decision in a hard moment.
- A fourth button among the pinned ones of the urge screen: there is no room for it.
- The person above the professional lines: the first thing to read has to be right for the worst case.
- Correcting `+33 06` by itself: the person has to be able to trust that the number is the one they typed.
- WhatsApp, Signal and others: each has its own link and would have to be declared, and the choice would tell which ones are installed.

## Consequences

- flust now holds the name and the number of someone else. They never leave without a tap, and the [threat model](../security/threat-model.md) lists them.
- A flust before this one opens a newer backup and leaves the person out, as any setting it does not know. A backup made before has nobody, and its restore replaces everything, the person of the phone included.
- On an iPhone, the keyboard may learn the name, as it may learn a note ([0036](0036-keyboard-learning.md)).

## Update 2027-01-01: on the urge screen

Someone who had added a person did not see them on the urge screen. They were behind "Idées noires ? Parler à quelqu'un", which reads as meant for a crisis, and nothing said that a friend was there too. This decision said that the help is where one looks for someone. That holds for the numbers, not for a person chosen for these very moments.

- When there is a person, and only then, the urge screen shows "Écrire à Léa" after the plans and before the reasons. It opens the messages app as the help does, with the same code, and a message that does not open gives the number in the same words. The call stays in the help: one way to reach them is enough there, and a message is the one that is easy to start.
- "Masquer" hides it with the plans and the reasons, the name included: someone else may read the screen. Screen readers hear it in the button, "Masquer mes plans, mes raisons et ma personne de confiance", and in what follows the tap. What is left does not say that there is a person: neither the line, nor the button that shows them again, nor the hint of the help button. Only without a plan or a reason is that line "Ta personne de confiance", without the name.
- The row comes with the plans and the reasons, never before them, so that it does not move down as they come. When they cannot be read, it shows alone. Nothing else on the screen waits for it. If it comes later than they do, it moves nothing that is pressed, so only its own button drops a tap that begins within 400 ms: "J'ai tenu" and the help always answer.
- Once the person is replaced, the line with the number of the one before goes, here and in the help.
- Someone kept that flust cannot read shows nothing there. The settings say so.
- "Idées noires ? Parler à quelqu'un" has not moved, and still opens the professionals first. Its hint for screen readers says that the person is there too, when there is one and they are not hidden.
- The name now shows by default on a screen that someone beside the person could read, as their plans do. They can hide all of it in one tap, and the choice is remembered.

Rejected: a line of its own in the pinned part, for lack of room, and the person in place of "Parler à quelqu'un", since a friend does not replace a professional.
