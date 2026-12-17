// Approved for the code compiled into Hermes only, permissive and asking for its notice: netlib's
// dtoa, the tables generated from the Unicode Character Database, the older Unicode, Inc. notice
// of llvh's ConvertUTF, which has no SPDX identifier, llvh itself, the LLVM copy of before the
// relicensing, and the portions of Python's math.fsum in Hermes' Math.sumPrecise. PSF-2.0 also
// asks whoever changes Python's code for a summary of the changes, which falls on Hermes, not on
// flust, which ships it unchanged.
const HERMES_LICENSES: readonly string[] = [
  'dtoa',
  'Unicode-3.0',
  'LicenseRef-Unicode-ConvertUTF',
  'NCSA',
  'PSF-2.0',
];

// The code compiled into Hermes is listed in licenses/native.json and licenses/ios.json with the
// version of the Hermes module or pod that bundles it, `<module or pod> <version>`. No npm package
// or Maven module has a version of that form.
const IN_HERMES = /^(com\.facebook\.hermes:hermes-android|hermes-engine) \S+$/;

// The licenses flust may ship a dependency under (docs/decisions/0043-third-party-licenses.md).
// Permissive licenses, MPL-2.0 like flust itself, and the public domain. Copyleft that would bind
// the app, GPL, LGPL and AGPL, and attribution-only content licenses such as CC-BY stay out.
export const ALLOWED_LICENSES: readonly string[] = [
  '0BSD',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BSL-1.0',
  'CC0-1.0',
  'ISC',
  'MIT',
  'MPL-2.0',
  'Unlicense',
  'Zlib',
  'blessing',
  // libjpeg-turbo, in Fresco's image transcoder: permissive, asks for an acknowledgement.
  'IJG',
  // For the code compiled into Hermes only.
  ...HERMES_LICENSES,
  'OFL-1.1',
];

// OFL-1.1 covers fonts, not code: only the font packages may use it.
const FONT_LICENSE = 'OFL-1.1';
const FONT_PACKAGE = /^@expo-google-fonts\//;

const ALLOWED_EXCEPTIONS: readonly string[] = ['LLVM-exception'];

type Token = string;

function tokenize(expression: string): Token[] {
  return expression
    .replace(/([()])/g, ' $1 ')
    .split(/\s+/)
    .filter((token) => token !== '');
}

// SPDX expressions: identifiers joined by AND and OR, with WITH for an exception and parentheses.
// AND binds tighter than OR. A choice passes when one side passes; a combination when every part
// does. Without a version, the licenses of the code compiled into Hermes do not pass.
export function licenseAllowed(expression: string, packageName: string, version = ''): boolean {
  const tokens = tokenize(expression);
  let position = 0;

  function identifier(): boolean {
    const token = tokens[position];
    position += 1;
    if (token === '(') {
      const value = or();
      if (tokens[position] !== ')') throw new Error(`Unbalanced license expression: ${expression}`);
      position += 1;
      return value;
    }
    if (token === undefined || token === ')' || /^(AND|OR|WITH)$/.test(token)) {
      throw new Error(`Malformed license expression: ${expression}`);
    }
    let allowed =
      ALLOWED_LICENSES.includes(token) &&
      (token !== FONT_LICENSE || FONT_PACKAGE.test(packageName)) &&
      (!HERMES_LICENSES.includes(token) || IN_HERMES.test(version));
    if (tokens[position] === 'WITH') {
      const exception = tokens[position + 1] ?? '';
      position += 2;
      allowed = allowed && ALLOWED_EXCEPTIONS.includes(exception);
    }
    return allowed;
  }

  function and(): boolean {
    let value = identifier();
    while (tokens[position] === 'AND') {
      position += 1;
      value = identifier() && value;
    }
    return value;
  }

  function or(): boolean {
    let value = and();
    while (tokens[position] === 'OR') {
      position += 1;
      value = and() || value;
    }
    return value;
  }

  const result = or();
  if (position !== tokens.length) throw new Error(`Malformed license expression: ${expression}`);
  return result;
}
