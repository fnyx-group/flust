import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { PassphraseField } from '@/ui/passphrase-field';

const PASSPHRASE = 'le chat dort sur le radiateur';

async function field(visible: boolean, value = PASSPHRASE) {
  await render(
    <PassphraseField
      label="Phrase de passe"
      value={value}
      visible={visible}
      onChangeText={() => {}}
    />,
  );
  return screen.getByLabelText('Phrase de passe');
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('PassphraseField on iOS', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
  });

  it('stays a secure field when shown, so that only the system keyboard types in it', async () => {
    const input = await field(true);

    expect(input.props.secureTextEntry).toBe(true);
    expect(input.props.keyboardType).toBe('default');
  });

  it('shows the passphrase under the field as text that cannot be selected', async () => {
    await field(true);

    const shown = screen.getByText(PASSPHRASE);
    expect(shown.props.selectable).toBe(false);
  });

  it('shows nothing under the field when hidden or empty', async () => {
    await field(false);
    expect(screen.queryByText(PASSPHRASE)).toBeNull();

    await field(true, '');
    expect(screen.queryByText(PASSPHRASE)).toBeNull();
  });

  it('is secure when hidden', async () => {
    expect((await field(false)).props.secureTextEntry).toBe(true);
  });
});

describe('PassphraseField on Android', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  it('shows the passphrase in the field, as a visible password', async () => {
    const input = await field(true);

    expect(input.props.secureTextEntry).toBe(false);
    expect(input.props.keyboardType).toBe('visible-password');
    expect(screen.queryByText(PASSPHRASE)).toBeNull();
  });

  it('is secure when hidden', async () => {
    const input = await field(false);

    expect(input.props.secureTextEntry).toBe(true);
    expect(input.props.keyboardType).toBe('default');
  });
});
