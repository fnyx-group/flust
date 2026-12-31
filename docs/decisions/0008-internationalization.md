# 0008 Internationalization

## Context

flust is developed in French and English. Adding languages later is easier if no text is written directly in the code.

## Decision

- French and English are available at launch.
- All user-facing strings are externalized, including notifications, rank names and daily quotes.
- Unsupported system languages fall back to English.
- Texts the system shows for flust, such as the Face ID prompt on iOS, are translated in `assets/native-strings/<language>.json`, referenced by `locales` in `app.json`. Each string sits under `ios` or `android`: Expo copies top-level keys to both platforms, and an iOS key in Android's `strings.xml` fails the release lint (`ExtraTranslation`). A test checks it.
- Plurals follow each language's rules. Dates and times follow the device locale, including 12 and 24 hour formats.

## Consequences

- Adding a language means adding a translation, without code changes.
- Layouts must allow longer strings, such as German, without truncation.
- Missing translations fall back to English instead of showing a key.
- Daily quotes must be written or translated in both languages.

## Update, 2026-12-27: no more quotes

The daily quotes were removed from home and from the reminders. There is nothing left to write or translate for them.

## Update, 2026-12-31: Spanish and German

flust is also in Spanish and German. Spanish is one text for Spain and Latin America, without the words that only one of them uses. The names of system settings are those of the phone in that language, and where Spain and Latin America have two names for one setting, the text avoids the name or gives both.

A new language takes more than a translation:

- its code in `src/lib/i18n/language.ts`, its texts in `src/lib/i18n/index.ts` and in `src/features/help/plain-help.tsx`, which works without i18n
- its plural rule in `src/lib/i18n/plural-rules.ts`
- its name in the `languages` texts of each language
- `assets/native-strings/<language>.json` and its line in `app.json`
- the name of the notebook in `assets/discreet/android/values-<language>/`

The tests then cover it: same keys and variables, forbidden signs, and the width of the words on a narrow screen with large text.

Someone who speaks the language from birth reads the texts before they are released. A test cannot hear a sentence that sounds wrong.
