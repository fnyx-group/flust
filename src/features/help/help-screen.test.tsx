import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, Linking, StyleSheet, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { HELP_REGIONS, helpEntries } from '@/domain/help-resources';
import { HelpRows } from '@/features/help/help-row';
import { HelpScreen } from '@/features/help/help-screen';
import { spokenAction } from '@/features/help/labels';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

jest.mock('@/data/native', () => ({}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'fr', regionCode: 'FR' }],
}));

const french = createI18n('fr');
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const LARGEST_TEXT = 2;
let storage: Storage;

function textScale(fontScale: number) {
  const window = { width: 360, height: 780, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

const Help = () => (
  <I18nextProvider i18n={french}>
    <StorageContext value={storage}>
      <HelpScreen />
    </StorageContext>
  </I18nextProvider>
);

const open = () => renderRouter({ index: () => null, help: Help }, { initialUrl: '/help' });

beforeEach(async () => {
  textScale(1);
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(() => {
  Dimensions.set(initial);
  jest.restoreAllMocks();
});

const everyEntry = HELP_REGIONS.flatMap((region) => helpEntries(region, region));

// With ordinary spaces, so that a number too long for its line wraps between two groups.
it.each([1, 1.3, LARGEST_TEXT])(
  'writes every number as it is dialed, at %s times',
  async (scale) => {
    textScale(scale);
    for (const entry of everyEntry) {
      const { unmount } = await render(
        <I18nextProvider i18n={french}>
          <HelpRows entry={entry} onOpen={jest.fn()} failure={null} />
        </I18nextProvider>,
      );
      expect(screen.getByText(entry.display, { normalizer: (text) => text })).toBeOnTheScreen();
      await unmount();
    }
  },
);

it('lists the numbers of France in their order, and calls the one that is tapped', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open();
  const names = helpEntries('FR', 'FR').flatMap((entry) =>
    entry.actions.map((action) => spokenAction(french.t, entry, action)),
  );
  const buttons = screen
    .getAllByRole('button')
    .map(({ props }) => String(props.accessibilityLabel));
  expect(buttons.filter((name) => names.includes(name))).toEqual(names);
  await fireEvent.press(screen.getByRole('button', { name: /^Appeler le 3 1 1 4/ }));
  expect(openURL).toHaveBeenCalledWith('tel:3114');
});

it('ends a row with a phone on a filled button of 48 points or more', async () => {
  await open();
  const row = screen.getByRole('button', { name: /^Appeler le 3 1 1 4/ });
  const last = row.children.at(-1);
  if (last === undefined || typeof last === 'string') throw new Error('The row has no button.');
  const { width, height, backgroundColor } =
    StyleSheet.flatten(last.props.style as ViewStyle) ?? {};
  expect(Math.min(Number(width), Number(height))).toBeGreaterThanOrEqual(48);
  expect(backgroundColor).toMatch(/^#/);
});

async function choose(country: string) {
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: /^Pays, / }));
  });
  await fireEvent.press(screen.getByText(country));
}

it('opens a message, not a call, from the second row of a service that takes both', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open();
  await choose('Canada');
  const row = screen.getByRole('button', { name: /^Envoyer un SMS au 9 8 8/ });
  expect(within(row).getByText('Ou par SMS au 988')).toBeOnTheScreen();
  openURL.mockClear();
  await fireEvent.press(row);
  expect(openURL.mock.calls).toEqual([['sms:988']]);
});

it('gives the number to dial when the phone cannot open, and says it', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No phone app'));
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await open();
  const failed = "L'appel ne s'est pas lancé. Tu peux composer le 3114 toi-même.";
  expect(screen.queryByText(failed)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Appeler le 3 1 1 4/ }));
  expect(await screen.findByText(failed)).toBeOnTheScreen();
  expect(announce).toHaveBeenCalledWith(failed);
});

// What is drawn, with the slop around it.
it('gives the country and the message row a target of 48 points or more', async () => {
  await open();
  await choose('Canada');
  const height = (name: RegExp) => {
    const { hitSlop, style } = screen.getByRole('button', { name }).props as {
      hitSlop?: number;
      style: ViewStyle;
    };
    const drawn = Number(StyleSheet.flatten(style)?.minHeight ?? 0);
    return { drawn, slop: 2 * (hitSlop ?? 0) };
  };
  expect(height(/^Envoyer un SMS au 9 8 8/).drawn).toBeGreaterThanOrEqual(48);
  const tag = screen.getByRole('button', { name: 'Pays, Canada' }).children[0];
  if (tag === undefined || typeof tag === 'string') throw new Error('The tag is not drawn.');
  const drawn = Number(StyleSheet.flatten(tag.props.style as ViewStyle)?.minHeight);
  expect(drawn + height(/^Pays, Canada/).slop).toBeGreaterThanOrEqual(48);
});

it('names the country on its tag, and changes the numbers with it', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'Pays, France' })).toBeOnTheScreen();
  await choose('Belgique');
  const tag = screen.getByRole('button', { name: 'Pays, Belgique' });
  expect(within(tag).getByText('Belgique')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^Appeler le 0 8 0 0 3 2 1 2 3/ })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Appeler le 3 1 1 4/ })).toBeNull();
});

it('gives a number with a star to dial by hand, without a button that would do nothing', async () => {
  await open();
  await choose('Chili');
  expect(screen.getByText('*4141')).toBeOnTheScreen();
  // One element for a screen reader, which reads the label and not the texts under it.
  const row = screen.getByLabelText(/^étoile 4 1 4 1, Prévention du suicide/);
  expect(row.props).toMatchObject({ accessible: true });
  expect(screen.queryByRole('button', { name: /4 1 4 1/ })).toBeNull();
  expect(screen.getByRole('button', { name: /^Appeler le 1 3 1/ })).toBeOnTheScreen();
});
