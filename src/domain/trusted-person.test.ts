import { ALL_HELP_ENTRIES } from '@/domain/help-resources';
import { err, ok } from '@/domain/result';
import {
  parsePersonMessage,
  parsePersonNumber,
  parseTrustedPerson,
  PERSON_MESSAGE_MAX_LENGTH,
  personCallUrl,
  personMessageUrl,
} from '@/domain/trusted-person';
import { unwrap } from '@test/arbitraries';

const NO_BREAK = '\u00a0';
const NON_BREAKING_HYPHEN = '\u2011';

describe('parsePersonNumber', () => {
  it.each([
    ['06 39 98 01 23', '0639980123'],
    ['06.39.98.01.23', '0639980123'],
    ['06-39-98-01-23', '0639980123'],
    ['+33 6 39 98 01 23', '+33639980123'],
    ['(+33) 6 39 98 01 23', '+33639980123'],
    ['0033 6 39 98 01 23', '0033639980123'],
    ['(415) 555-0132', '4155550132'],
    ['+1 415/555.0132', '+14155550132'],
    // Countries that keep the 0 after their code.
    ['+39 06 1234 5678', '+390612345678'],
    ['+225 07 01 02 03 04', '+2250701020304'],
    // Short, in a small country.
    ['24 012', '24012'],
    [['06', '39', '98', '01', '23'].join(NON_BREAKING_HYPHEN), '0639980123'],
  ])('dials %s as %s, and keeps it as it was written', (written, dialed) => {
    expect(parsePersonNumber(written)).toEqual(ok({ written, dialed }));
  });

  it('leaves out the signs nobody sees in a number copied from a contact', () => {
    const copied = `\u202a+33${NO_BREAK}6 39 98 01 23\u202c `;
    expect(parsePersonNumber(copied)).toEqual(
      ok({ written: '+33 6 39 98 01 23', dialed: '+33639980123' }),
    );
  });

  it.each([
    ['', 'empty'],
    [' \u200e ', 'empty'],
    ['Camille', 'not-a-number'],
    ['06 39 98 01 23 (home)', 'not-a-number'],
    ['06+39980123', 'not-a-number'],
    ['++33639980123', 'not-a-number'],
    ['+0639980123', 'not-a-number'],
    ['()', 'not-a-number'],
    // Codes for the phone or its operator, never for a person.
    ['*#06#', 'not-a-number'],
    ['#31#0639980123', 'not-a-number'],
    ['**21*0639980123#', 'not-a-number'],
    ['0639980123,,1234', 'not-a-number'],
    ['0639980123?body=x', 'not-a-number'],
    ['0639', 'too-short'],
    ['+33 6', 'too-short'],
    ['06 39 98 01 23 06 39 98 01', 'too-long'],
    ['0033 6 39 98 01 23 45 67 89', 'too-long'],
    ['+33 06 39 98 01 23', 'trunk-zero'],
    ['+33 (0)6 39 98 01 23', 'trunk-zero'],
    ['0033 (0) 6 39 98 01 23', 'trunk-zero'],
    ['+49 (0)151 12345678', 'trunk-zero'],
    // Where the country keeps its 0, or may do so: nothing says to take it out.
    ['+39 (0)6 1234 5678', 'bracketed-zero'],
    ['+225 (0)7 01 02 03 04', 'bracketed-zero'],
    ['0046 ( 0 )70 123 45 67', 'bracketed-zero'],
  ])('refuses %j as %s', (raw, error) => {
    expect(parsePersonNumber(raw)).toEqual(err(error));
  });

  it.each(['33', '262', '590', '594', '596', '31', '32', '41', '44', '49', '353', '212', '213'])(
    'refuses a 0 after +%s, which nobody dials there',
    (code) => {
      expect(parsePersonNumber(`+${code} 0612 345 678`)).toEqual(err('trunk-zero'));
      expect(parsePersonNumber(`00${code} 0612 345 678`)).toEqual(err('trunk-zero'));
      expect(parsePersonNumber(`+${code} 612 345 678`).ok).toBe(true);
    },
  );

  it.each([
    '+32 800 32 123',
    '0032 800 32 123',
    '+32 (0)800 32 123',
    '+49 800 111 0 111',
    '+44 116 123',
    '+353 116 123',
    '+352 45 45 45',
    '+39 02 2327 2327',
    '+52 800 911 2000',
    '+54 800 999 0091',
    '+56 4141',
    '+33 3114',
  ])('refuses the help number %s after the code of its country', (raw) => {
    expect(parsePersonNumber(raw)).toEqual(err('help-number'));
  });

  it('takes the digits of a help number after the code of another country', () => {
    expect(parsePersonNumber('+34 800 32 123').ok).toBe(true);
  });

  it('never takes a help number for the one of a person', () => {
    for (const { display } of ALL_HELP_ENTRIES) {
      const error = display.startsWith('*') ? 'not-a-number' : 'help-number';
      expect(parsePersonNumber(display)).toEqual(err(error));
      expect(parsePersonNumber(display.replace(/\*/g, ''))).toEqual(err('help-number'));
    }
    expect(parsePersonNumber('1-1-2')).toEqual(err('help-number'));
    // Emergency numbers of countries that are not in the help.
    for (const short of ['119', '000', '1669']) {
      expect(parsePersonNumber(short)).toEqual(err('too-short'));
    }
  });
});

describe('parsePersonMessage', () => {
  it('keeps the text on one line, with ordinary spaces', () => {
    expect(parsePersonMessage(' Tu es là\u202f?\nAppelle-moi. ')).toEqual(
      ok('Tu es là ? Appelle-moi.'),
    );
  });

  it('takes an empty text for the one of flust', () => {
    expect(parsePersonMessage('  \n')).toEqual(ok(null));
  });

  it.each(['Toi & moi', 'Un café + un tour', '100 % sûr'])(
    'refuses a sign that some apps lose, in %j',
    (text) => {
      expect(parsePersonMessage(text)).toEqual(err('signs'));
    },
  );

  it('refuses a text over the limit', () => {
    expect(parsePersonMessage('a'.repeat(PERSON_MESSAGE_MAX_LENGTH)).ok).toBe(true);
    expect(parsePersonMessage('a'.repeat(PERSON_MESSAGE_MAX_LENGTH + 1))).toEqual(err('too-long'));
  });

  it('drops half of an emoji cut by the field, and keeps a whole one', () => {
    expect(parsePersonMessage('Viens \ud83d')).toEqual(ok('Viens'));
    expect(parsePersonMessage('Viens \ud83d\ude42')).toEqual(ok('Viens \ud83d\ude42'));
  });
});

describe('parseTrustedPerson', () => {
  const written = { name: ' Léa ', number: '06 39 98 01 23', message: '' };

  it('reads the three fields', () => {
    expect(parseTrustedPerson(written)).toEqual(
      ok({
        name: 'Léa',
        number: { written: '06 39 98 01 23', dialed: '0639980123' },
        message: null,
      }),
    );
  });

  it.each([
    [{ name: ' ' }, 'name-empty'],
    [{ name: 'a'.repeat(41) }, 'name-too-long'],
    [{ number: '' }, 'number-empty'],
    [{ number: '3114' }, 'number-help-number'],
    [{ message: 'a & b' }, 'message-signs'],
  ])('says which field is wrong: %j', (change, error) => {
    expect(parseTrustedPerson({ ...written, ...change })).toEqual(err(error));
  });
});

describe('the links', () => {
  const number = unwrap(parsePersonNumber('+33 6 39 98 01 23'));

  it('calls the digits, with the plus of a country code', () => {
    expect(personCallUrl(number)).toBe('tel:+33639980123');
  });

  it('puts the text after "?" on Android and after "&" on iOS', () => {
    const text = "Salut, tu as un moment ? J'aimerais te parler, à toi.";
    const escaped =
      "Salut%2C%20tu%20as%20un%20moment%20%3F%20J'aimerais%20te%20parler%2C%20%C3%A0%20toi.";
    expect(personMessageUrl(number, text, 'android')).toBe(`sms:+33639980123?body=${escaped}`);
    expect(personMessageUrl(number, text, 'ios')).toBe(`sms:+33639980123&body=${escaped}`);
  });

  // As the messages app of Android's open source project reads it: the whole link decoded, cut at
  // "&", then decoded again as a form.
  it('gives the same text to an app that decodes the link twice', () => {
    const text = unwrap(parsePersonMessage('Tu es là ? Ça va = pas fort ; rappelle-moi #vite'));
    if (text === null) throw new Error('No text.');
    const whole = decodeURIComponent(personMessageUrl(number, text, 'android').slice(4));
    const [body] = whole.slice(whole.indexOf('?') + 1).split('&');
    expect(decodeURIComponent(String(body).slice(5).replace(/\+/g, ' '))).toBe(text);
  });
});
