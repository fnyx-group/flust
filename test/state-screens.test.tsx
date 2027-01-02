import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { render } from '@testing-library/react-native';
import { AccessibilityInfo, BackHandler, Dimensions, Linking } from 'react-native';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RootErrorBoundary } from '@/features/errors/root-error-boundary';
import { ErrorFallback } from '@/features/errors/error-fallback';
import { SafeModeScreen } from '@/features/errors/safe-mode-screen';
import { NotFoundScreen } from '@/features/navigation/not-found-screen';
import { EraseFailedScreen } from '@/features/storage/erase-failed-screen';
import { ErasingScreen } from '@/features/storage/erasing-screen';
import { FilterLeftScreen } from '@/features/storage/filter-left-screen';
import { ResetScreen } from '@/features/storage/reset-screen';
import { RestoringScreen } from '@/features/storage/restoring-screen';
import { RetryScreen } from '@/features/storage/retry-screen';
import { createI18n } from '@/lib/i18n';
import { themes } from '@/ui/palettes';
import { DELIBERATE_MS } from '@/ui/use-deliberate';

import { scrollOf } from './fakes/fake-places';
import { touch } from './touch';

// The screens that say what went wrong. They get translations and nothing else: no theme, storage,
// session or lock, since any of them may be what failed.

let mockAnswer: (allowed: boolean) => void = () => undefined;
jest.mock('@/data/native', () => ({}));
jest.mock('@/features/reminders/notifier', () => ({ notifier: {} }));
jest.mock('@/features/errors/report-access', () => ({
  canOpenReport: () => new Promise((resolve) => (mockAnswer = resolve)),
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const english = createI18n('en');
const french = createI18n('fr');
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const nothing = () => undefined;

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

async function show(element: ReactElement, fontScale = 1, language: 'en' | 'fr' = 'en') {
  const window = { width: 320, height: 711, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  const Layout = () => (
    <I18nextProvider i18n={language === 'en' ? english : french}>
      <Stack screenOptions={{ headerShown: false }} />
    </I18nextProvider>
  );
  await renderRouter(
    { _layout: Layout, index: () => element, other: () => null },
    { initialUrl: '/' },
  );
  await pass(0);
}

const button = (name: string) => screen.getByRole('button', { name });

function scrolls(name: string): boolean {
  let host = button(name).parent;
  while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
  return host !== null;
}

const safeMode = (props: Partial<Parameters<typeof SafeModeScreen>[0]> = {}) => (
  <SafeModeScreen
    reason="launch"
    onRetry={nothing}
    onErased={nothing}
    onEraseFailed={nothing}
    {...props}
  />
);

const screens: Record<string, [ReactElement, readonly string[]]> = {
  'an error on a screen': [
    <ErrorFallback key="" onRetry={nothing} onHome={nothing} />,
    ['Try again', 'Back to home'],
  ],
  'an unknown screen': [<NotFoundScreen key="" />, ['Back to home']],
  'storage that does not open': [
    <RetryScreen
      key=""
      reason="storage-unavailable"
      retried
      onRetry={nothing}
      onSafeMode={nothing}
    />,
    ['Try again', 'Open safe mode'],
  ],
  'data that cannot be decrypted': [
    <ResetScreen key="" reason="key-missing" onRetry={nothing} onReset={nothing} />,
    ['Erase and start over', 'Try again'],
  ],
  'an erase that failed': [
    <EraseFailedScreen key="" onRetry={nothing} onSafeMode={nothing} />,
    ['Try again', 'Open safe mode'],
  ],
  'a filter left': [<FilterLeftScreen key="" onContinue={nothing} />, ['Try again', 'Continue']],
  'safe mode': [safeMode(), ['Try again']],
};

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  Dimensions.set(initial);
  jest.useRealTimers();
});

it.each(Object.entries(screens))(
  'shows %s without anything else, dark, with its actions in place at the largest text',
  async (_, [element, actions]) => {
    await show(element, 2);
    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(JSON.stringify(screen.toJSON())).toContain(themes.dark.colors.text);
    for (const action of actions) expect(scrolls(action)).toBe(false);
  },
);

it.each([
  ['Erasing', <ErasingScreen key="" />],
  ['Restoring', <RestoringScreen key="" />],
])('says that it is %s, with nothing to tap', async (title, element) => {
  await show(element);
  expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
  expect(screen.queryAllByRole('button')).toEqual([]);
});

const RESET = {
  en: {
    'key-missing': [
      "flust can't read your data",
      'The key that protects it is no longer on this phone. This happens after a restore or a transfer.',
      "Erasing is permanent. You'll only be able to get back what is in a backup.",
      "Everything flust holds will be deleted. This is permanent. You'll only be able to get back what is in a backup.",
    ],
    'database-unreadable': [
      "flust can't read your data",
      "This phone's key may not match, or the file is damaged.",
      "Erasing is permanent. You'll only be able to get back what is in a backup.",
      "Everything flust holds will be deleted. This is permanent. You'll only be able to get back what is in a backup.",
    ],
    'journey-corrupted': [
      "The dates of your journey don't add up",
      "flust can't count your streak, and trying again won't change that.",
      "Erasing is permanent. Everything flust holds will be deleted, your journal included. You'll only be able to get back what is in a backup.",
      "Everything flust holds will be deleted, your journal included. This is permanent. You'll only be able to get back what is in a backup.",
    ],
  },
  fr: {
    'key-missing': [
      'flust ne peut pas lire tes données',
      "La clé qui les protège n'est plus sur ce téléphone. Ça arrive après une restauration ou un transfert.",
      "Effacer, c'est définitif. Tu pourras retrouver seulement ce qui est dans une sauvegarde.",
      "Tout ce que contient flust sera supprimé. C'est définitif. Tu pourras retrouver seulement ce qui est dans une sauvegarde.",
    ],
    'database-unreadable': [
      'flust ne peut pas lire tes données',
      'La clé de ce téléphone ne correspond peut-être pas, ou le fichier est abîmé.',
      "Effacer, c'est définitif. Tu pourras retrouver seulement ce qui est dans une sauvegarde.",
      "Tout ce que contient flust sera supprimé. C'est définitif. Tu pourras retrouver seulement ce qui est dans une sauvegarde.",
    ],
    'journey-corrupted': [
      'Les dates de ton parcours ne collent pas',
      "flust ne peut pas calculer ta série, et réessayer n'y changera rien.",
      "Effacer, c'est définitif. Tout ce que contient flust sera supprimé, ton journal compris. Tu pourras retrouver seulement ce qui est dans une sauvegarde.",
      "Tout ce que contient flust sera supprimé, ton journal compris. C'est définitif. Tu pourras retrouver seulement ce qui est dans une sauvegarde.",
    ],
  },
} as const;
const LANGUAGES = ['en', 'fr'] as const;
const REASONS = ['key-missing', 'database-unreadable', 'journey-corrupted'] as const;
const startOver = { en: 'Erase and start over', fr: 'Effacer et recommencer' };
const cancel = { en: 'Cancel', fr: 'Annuler' };

// The title, the reason, what is lost, and what is lost again on the confirmation.
it.each(LANGUAGES.flatMap((language) => REASONS.map((reason) => [language, reason] as const)))(
  'says in %s why data is offered to be erased, and what is lost: %s',
  async (language, reason) => {
    const onReset = jest.fn();
    const [title, why, lost, confirmed] = RESET[language][reason];
    await show(<ResetScreen reason={reason} onRetry={nothing} onReset={onReset} />, 1, language);
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    expect(screen.getByText(why)).toBeOnTheScreen();
    expect(screen.getByText(lost)).toBeOnTheScreen();
    await pass(DELIBERATE_MS);
    await fireEvent.press(button(startOver[language]));
    expect(onReset).not.toHaveBeenCalled();
    expect(screen.getByText(confirmed)).toBeOnTheScreen();
    expect(button(cancel[language])).toBeOnTheScreen();
  },
);

// Red is for what erases, and trying again or cancelling never has it.
it.each(REASONS)('has the danger color on what erases alone: %s', async (reason) => {
  const { danger } = themes.dark.colors;
  const inRed = () =>
    screen
      .getAllByRole('button')
      .filter((one) => JSON.stringify(one.toJSON()).includes(`"color":"${danger}"`));
  await show(<ResetScreen reason={reason} onRetry={nothing} onReset={nothing} />);
  expect(screen.getByText(startOver.en)).toHaveStyle({ color: danger });
  expect(screen.getByText('Try again')).not.toHaveStyle({ color: danger });
  expect(inRed()).toHaveLength(1);
  await pass(DELIBERATE_MS);
  await fireEvent.press(button(startOver.en));
  expect(screen.getByText('Erase everything')).toHaveStyle({ color: danger });
  expect(screen.getByText('Cancel')).not.toHaveStyle({ color: danger });
  expect(inRed()).toHaveLength(1);
});

// What is untouched, what may remain, and what to do. A word that says more than flust knows fails.
it.each([
  [
    'an error',
    <ErrorFallback key="" onRetry={nothing} />,
    "This error didn't touch your data.",
    "Cette erreur n'a pas touché à tes données.",
  ],
  [
    'storage not ready',
    <RetryScreen key="" reason="key-unavailable" onRetry={nothing} />,
    "Your phone isn't ready yet. Unlock it, then try again.",
    "Ton téléphone n'est pas encore prêt. Déverrouille-le, puis réessaie.",
  ],
  [
    'an update of the data that failed',
    <RetryScreen key="" reason="migration-failed" onRetry={nothing} />,
    "Your data couldn't be updated. Nothing was erased. Try again.",
    "La mise à jour de tes données n'a pas marché. Rien n'a été effacé. Réessaie.",
  ],
  [
    'a read that failed',
    <RetryScreen key="" reason="storage-failed" onRetry={nothing} />,
    "flust couldn't read your data. This doesn't erase anything. Try again.",
    "flust n'a pas pu lire tes données. Ça n'efface rien. Réessaie.",
  ],
  [
    'an erase that failed',
    <EraseFailedScreen key="" onRetry={nothing} />,
    'Some data may still be here. Try again.',
    'Des données sont peut-être encore là. Réessaie.',
  ],
  [
    'safe mode after two launches',
    safeMode(),
    "flust couldn't start, twice in a row. Here, flust doesn't open your data.",
    "flust n'a pas réussi à démarrer, deux fois de suite. Ici, flust n'ouvre pas tes données.",
  ],
  [
    'safe mode after an erase cut short',
    safeMode({ reason: 'unfinished' }),
    "Erasing didn't finish. Some data may still be here.",
    "L'effacement n'est pas allé jusqu'au bout. Des données sont peut-être encore là.",
  ],
  [
    'safe mode without a check',
    safeMode({ reason: 'unchecked' }),
    "flust can't tell whether an erase was cut short. Your data wasn't opened.",
    "flust ne sait pas si un effacement s'est arrêté en route. Tes données n'ont pas été ouvertes.",
  ],
  [
    'safe mode for storage that does not open',
    safeMode({ reason: 'unopened' }),
    'Your data may still be here. Restart the phone before choosing to erase.',
    "Tes données sont peut-être encore là. Redémarre le téléphone avant de choisir d'effacer.",
  ],
  [
    'a filter left',
    <FilterLeftScreen key="" onContinue={nothing} />,
    "flust couldn't remove everything from Screen Time. Apple's filter, app blocking or the setting that keeps apps from being deleted may still be on.",
    "flust n'a pas pu tout retirer de Temps d'écran. Le filtre d'Apple, le blocage d'apps ou le réglage qui empêche d'en supprimer est peut-être encore actif.",
  ],
])('says what flust knows of %s, in both languages', async (_, element, inEnglish, inFrench) => {
  await show(element, 1, 'en');
  expect(screen.getByText(inEnglish)).toBeOnTheScreen();
  await screen.unmount();
  await show(element, 1, 'fr');
  expect(screen.getByText(inFrench)).toBeOnTheScreen();
});

it('says nothing of a backup when there was nothing to lose', async () => {
  await show(<ResetScreen reason="key-missing" erased onRetry={nothing} onReset={nothing} />);
  expect(screen.queryByText(/backup/)).toBeNull();
});

it('says that the filter may still be on, how to remove it, and what comes later', async () => {
  await show(<FilterLeftScreen onContinue={nothing} />);
  for (const text of [/may still be on/, /open Settings, then Screen Time/, /20 minute wait/]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
});

// It brings its own translations and theme, above every provider.
it('reads the title of a message that took the place of a screen, not of one that was opened', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  const read = async (element: ReactElement) => {
    announce.mockClear();
    await show(element);
    return announce.mock.calls.map(([text]) => text);
  };
  await read(<ErrorFallback onRetry={nothing} />);
  expect(await read(<ErrorFallback onRetry={nothing} />)).toHaveLength(1);
  expect(await read(<NotFoundScreen />)).toEqual([]);
});

it('says that the whole app failed, from nothing at all', async () => {
  const retry = jest.fn(async () => undefined);
  await render(
    // The router gives it the insets.
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 780 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <RootErrorBoundary error={new Error('test')} retry={retry} />
    </SafeAreaProvider>,
  );
  expect(screen.getByRole('header', { name: 'Something went wrong' })).toBeOnTheScreen();
  expect(screen.getByText("This error didn't touch your data. Try again.")).toBeOnTheScreen();
  await fireEvent.press(button('Try again'));
  expect(retry).toHaveBeenCalledTimes(1);
});

it('shows that the text goes on under the buttons, until its end', async () => {
  await show(safeMode({ reason: 'unopened' }), 2);
  const sign = () => screen.queryByTestId('more-below', { includeHiddenElements: true });
  const scroll = scrollOf(button('Erase everything'));
  await fireEvent(scroll, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 280, height: 200 } },
  });
  expect(sign()).toBeNull();
  await fireEvent(scroll, 'contentSizeChange', 280, 420);
  expect(sign()).not.toBeNull();
  await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 100 } } });
  expect(sign()).not.toBeNull();
  await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 220 } } });
  expect(sign()).toBeNull();
});

const NO_HELP = ['an unknown screen', 'a filter left'];

it.each(Object.entries(screens).filter(([name]) => !NO_HELP.includes(name)))(
  'gives the help numbers over %s, and comes back to it',
  async (_, [element, buttons]) => {
    await show(element, 2);
    await fireEvent.press(button('Need help?'));
    expect(screen.getByRole('header', { name: 'Need help?' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Call 1 1 2/ })).toBeOnTheScreen();
    for (const name of buttons) expect(screen.queryByRole('button', { name })).toBeNull();
    await fireEvent.press(button('Back'));
    for (const name of buttons) expect(button(name)).toBeOnTheScreen();
  },
);

it('takes no tap meant for the screen before, as the help opens and closes', async () => {
  const retry = jest.fn();
  const openURL = jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined);
  await show(<ErrorFallback onRetry={retry} />);
  await pass(1000);
  await fireEvent.press(button('Need help?'));
  await touch(screen.getByRole('button', { name: /^Call 1 1 2/ }));
  expect(openURL).not.toHaveBeenCalled();
  await pass(1000);
  await fireEvent.press(button('Back'));
  await touch(button('Try again'));
  expect(retry).not.toHaveBeenCalled();
  await pass(1000);
  await touch(button('Try again'));
  expect(retry).toHaveBeenCalledTimes(1);
});

it('leaves the back button of Android to the screen opened over the help of a failed one', async () => {
  type Answer = Parameters<typeof BackHandler.addEventListener>[1];
  let answers: Answer[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, answer) => {
    answers.push(answer);
    return { remove: () => void (answers = answers.filter((other) => other !== answer)) };
  });
  await show(<ErrorFallback onRetry={nothing} />);
  const before = answers.length;
  await fireEvent.press(button('Need help?'));
  expect(answers).toHaveLength(before + 1);
  const [help] = answers.slice(-1);
  await act(async () => router.push('/other'));
  expect(answers).not.toContain(help);
  await act(async () => router.back());
  expect(button('Back')).toBeOnTheScreen();
  expect(answers.length).toBe(before + 1);
});

it('gives the help numbers when the whole app failed, from nothing at all', async () => {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 780 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <RootErrorBoundary error={new Error('test')} retry={async () => undefined} />
    </SafeAreaProvider>,
  );
  await fireEvent.press(button('Need help?'));
  expect(screen.getByRole('button', { name: /^Call 1 1 2/ })).toBeOnTheScreen();
  await fireEvent.press(button('Back'));
  expect(button('Try again')).toBeOnTheScreen();
});

describe('safe mode', () => {
  it('does not close for a double tap meant for the button that opened it', async () => {
    const onRetry = jest.fn();
    await show(safeMode({ onRetry }));
    await fireEvent.press(button('Try again'));
    await fireEvent.press(button('Try again'));
    expect(onRetry).not.toHaveBeenCalled();
    await pass(DELIBERATE_MS);
    await fireEvent.press(button('Try again'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('opens the erase screen for a deliberate tap only', async () => {
    const onNavigate = jest.fn();
    await show(safeMode({ onNavigate }));
    await fireEvent.press(button('Erase everything'));
    await fireEvent.press(button('Erase everything'));
    expect(onNavigate).not.toHaveBeenCalled();
    await pass(DELIBERATE_MS);
    await fireEvent.press(button('Erase everything'));
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('keeps the report closed until the phone has answered, and says so when it refuses', async () => {
    await show(safeMode());
    expect(button('See the error report')).toHaveProp(
      'accessibilityHint',
      'You may need to unlock your phone first.',
    );
    await fireEvent.press(button('See the error report'));
    expect(button('See the error report')).toBeDisabled();
    await act(async () => mockAnswer(false));
    expect(screen.getByRole('alert')).toHaveTextContent("The phone didn't confirm it's you.");
    expect(button('See the error report')).toBeEnabled();
  });

  it('reads the title of what it opens, and its own on the way back', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockClear();
    await show(safeMode());
    announce.mockClear();
    await pass(DELIBERATE_MS);
    await fireEvent.press(button('Erase everything'));
    await fireEvent.press(button('Back'));
    expect(announce.mock.calls.map(([text]) => text)).toEqual(['Erase everything', 'Safe mode']);
  });
});
