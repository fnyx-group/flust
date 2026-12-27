import { licenseAllowed } from './allowed';

describe('the allowed licenses', () => {
  it.each(['MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC', 'MPL-2.0', 'CC0-1.0', 'blessing'])(
    'allow %s',
    (license) => {
      expect(licenseAllowed(license, 'some-package')).toBe(true);
    },
  );

  it.each([
    'GPL-2.0',
    'GPL-3.0-only',
    'LGPL-2.1',
    'AGPL-3.0',
    'CC-BY-4.0',
    'CC-BY-SA-4.0',
    'UNKNOWN',
    'LicenseRef-Other',
  ])('refuse %s', (license) => {
    expect(licenseAllowed(license, 'some-package')).toBe(false);
  });

  it('allows a choice when one side is allowed', () => {
    expect(licenseAllowed('(BSD-3-Clause OR GPL-2.0)', 'node-forge')).toBe(true);
    expect(licenseAllowed('GPL-2.0 OR LGPL-2.1', 'a')).toBe(false);
  });

  it('allows a combination only when every part is allowed', () => {
    expect(licenseAllowed('MIT AND Apache-2.0', 'a')).toBe(true);
    expect(
      licenseAllowed('Unicode-3.0 AND LicenseRef-Unicode-ConvertUTF', 'a', 'hermes-engine 1.0.0'),
    ).toBe(true);
    expect(licenseAllowed('MIT AND GPL-2.0', 'a')).toBe(false);
  });

  it('reads AND before OR', () => {
    expect(licenseAllowed('GPL-2.0 OR MIT AND ISC', 'a')).toBe(true);
    expect(licenseAllowed('MIT OR GPL-2.0 AND ISC', 'a')).toBe(true);
    expect(licenseAllowed('(MIT OR GPL-2.0) AND GPL-3.0', 'a')).toBe(false);
  });

  it('keeps OFL-1.1 for the font packages', () => {
    expect(licenseAllowed('MIT AND OFL-1.1', '@expo-google-fonts/inter-tight')).toBe(true);
    expect(licenseAllowed('MIT AND OFL-1.1', 'some-package')).toBe(false);
  });

  describe.each(['dtoa', 'Unicode-3.0', 'LicenseRef-Unicode-ConvertUTF', 'NCSA', 'PSF-2.0'])(
    'keeps %s for the code compiled into Hermes',
    (license) => {
      it('allows it in the Hermes module and pod', () => {
        expect(
          licenseAllowed(license, 'dtoa', 'com.facebook.hermes:hermes-android 260318099.0.5'),
        ).toBe(true);
        expect(licenseAllowed(license, 'dtoa', 'hermes-engine 260318099.0.5')).toBe(true);
      });

      it('refuses it anywhere else', () => {
        expect(licenseAllowed(license, 'some-package', '1.0.0')).toBe(false);
        expect(licenseAllowed(license, 'some-package')).toBe(false);
        expect(licenseAllowed(license, 'GIFLIB', 'com.facebook.fresco:animated-gif 3.7.0')).toBe(
          false,
        );
        expect(licenseAllowed(license, 'a', 'hermes-engine-fork 1.0.0')).toBe(false);
      });
    },
  );

  it('allows a choice with a Hermes license elsewhere only through its other side', () => {
    expect(licenseAllowed('NCSA OR MIT', 'a', '1.0.0')).toBe(true);
    expect(licenseAllowed('NCSA AND MIT', 'a', '1.0.0')).toBe(false);
  });

  it('allows the LLVM exception only', () => {
    expect(licenseAllowed('Apache-2.0 WITH LLVM-exception', 'libc++')).toBe(true);
    expect(licenseAllowed('GPL-2.0 WITH Classpath-exception-2.0', 'a')).toBe(false);
  });

  it('fails on an expression it cannot read', () => {
    expect(() => licenseAllowed('(MIT', 'a')).toThrow('Unbalanced');
    expect(() => licenseAllowed('MIT AND', 'a')).toThrow('Malformed');
    expect(() => licenseAllowed('MIT ISC', 'a')).toThrow('Malformed');
  });
});
