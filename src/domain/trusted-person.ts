import { parseCustomText, type CustomText } from '@/domain/custom-text';
import { isHelpNumber } from '@/domain/help-resources';
import { err, ok, type Result } from '@/domain/result';

export const PERSON_NAME_MAX_LENGTH = 40;
export const PERSON_MESSAGE_MAX_LENGTH = 200;
// Room for the spaces and the signs around the digits.
export const PERSON_NUMBER_MAX_LENGTH = 40;

// `written` is the number as the person typed it, which is what flust shows. `dialed` is the same
// digits without what only helps to read them, for the links.
export type PersonNumber = { readonly written: string; readonly dialed: string };

// `message` is the person's own text, or null for the one flust offers, in the language of the app.
export type TrustedPerson = {
  readonly name: CustomText;
  readonly number: PersonNumber;
  readonly message: CustomText | null;
};

export type PersonNumberError =
  | 'empty'
  | 'not-a-number'
  | 'too-short'
  | 'too-long'
  | 'trunk-zero'
  | 'bracketed-zero'
  | 'help-number';
export type PersonMessageError = 'too-long' | 'signs';
export type TrustedPersonError =
  'name-empty' | 'name-too-long' | `number-${PersonNumberError}` | `message-${PersonMessageError}`;

// Marks of direction and other signs without a width, which a number copied from a contact brings
// along and nobody sees.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
// Spaces, dots, dashes of every width, slashes and brackets.
const SEPARATORS = /[\s.\-\u2010-\u2015\u2212/()]/g;

// The shortest number of a person anywhere has 5 digits or so: under that are short codes and the
// emergency numbers. E.164 allows 15, after the 00 that some write in the place of the plus.
const MIN_DIGITS = 5;
const MIN_INTERNATIONAL_DIGITS = 7;
const MAX_DIGITS = 15;

// Country codes after which the first 0 is never dialed: +33 6, not +33 06. Others, such as Italy and
// Côte d'Ivoire, keep it, so the rule cannot be the same for all. France and its overseas
// departments, the Netherlands, Belgium, Switzerland, the United Kingdom, Germany, Ireland, Morocco
// and Algeria (sources in docs/decisions/0075-trusted-person.md).
const DROPS_ZERO = /^(?:33|262|590|594|596|31|32|41|44|49|353|212|213)0/;
// The other way to write that 0, as in +33 (0)6.
const BRACKETED_ZERO = /\(\s*0\s*\)/;

// The number is never corrected: what cannot be right is refused with the reason.
export function parsePersonNumber(raw: string): Result<PersonNumber, PersonNumberError> {
  const written = raw.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  if (written === '') return err('empty');
  const dialed = written.replace(SEPARATORS, '');
  // No letters, and no * or #, which are codes for the phone or its operator.
  if (!/^\+?\d+$/.test(dialed)) return err('not-a-number');
  if (isHelpNumber(dialed)) return err('help-number');

  const international = /^(?:\+|00)(\d*)$/.exec(dialed)?.[1];
  if (international !== undefined) {
    if (DROPS_ZERO.test(international)) return err('trunk-zero');
    // Whether this country dials it is not known here, so the person is asked.
    if (BRACKETED_ZERO.test(written)) return err('bracketed-zero');
    if (international.length < MIN_INTERNATIONAL_DIGITS) return err('too-short');
    // No country code starts with 0.
    if (international.startsWith('0')) return err('not-a-number');
    if (international.length > MAX_DIGITS) return err('too-long');
  } else {
    if (dialed.length < MIN_DIGITS) return err('too-short');
    if (dialed.length > MAX_DIGITS) return err('too-long');
  }
  return ok({ written, dialed });
}

// Half of an emoji, which a field cut at its limit can leave: a link cannot carry it.
const HALF_SIGNS = /[\ud800-\udfff]/gu;
// The messages app of Android's open source project decodes the link twice: it cuts a text at "&",
// loses "+", and can stop on "%" (docs/decisions/0075-trusted-person.md).
const LOST_SIGNS = /[&+%]/;

// Null for an empty text, which means the one flust offers. Unlike the texts of the interface, a
// message has ordinary spaces only: a narrow one makes a text message twice as long.
export function parsePersonMessage(raw: string): Result<CustomText | null, PersonMessageError> {
  const text = parseCustomText(raw.replace(HALF_SIGNS, ''), PERSON_MESSAGE_MAX_LENGTH);
  if (!text.ok) return text.error === 'empty' ? ok(null) : err('too-long');
  return LOST_SIGNS.test(text.value) ? err('signs') : ok(text.value);
}

type Written = { readonly name: string; readonly number: string; readonly message: string };

// What the person wrote, checked field by field, in the order of the fields.
export function parseTrustedPerson(written: Written): Result<TrustedPerson, TrustedPersonError> {
  const name = parseCustomText(written.name, PERSON_NAME_MAX_LENGTH);
  if (!name.ok) return err(`name-${name.error}` as const);
  const number = parsePersonNumber(written.number);
  if (!number.ok) return err(`number-${number.error}` as const);
  const message = parsePersonMessage(written.message);
  if (!message.ok) return err(`message-${message.error}` as const);
  return ok({ name: name.value, number: number.value, message: message.value });
}

export function personCallUrl({ dialed }: PersonNumber): string {
  return `tel:${dialed}`;
}

// RFC 5724 puts the text after "?", which Android follows. Messages on iOS wants "&". Everything
// but letters, digits and a few plain signs is escaped in the text.
export function personMessageUrl(
  { dialed }: PersonNumber,
  text: string,
  platform: 'ios' | 'android',
): string {
  return `sms:${dialed}${platform === 'ios' ? '&' : '?'}body=${encodeURIComponent(text)}`;
}
