import { act, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import type { Plan, Reason } from '@/domain/onboarding';
import { PlansAndReasons } from '@/features/emergency/plans-and-reasons';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { typography } from '@/ui/theme';
import { heightOf } from '@test/heights';
import { touch } from '@test/touch';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const english = createI18n('en');
const PLAN: Plan = { trigger: 'stress', action: { kind: 'preset', id: 'walk-ten-minutes' } };
const REASON: Reason = { kind: 'preset', id: 'energy' };

type TextsProps = { plans?: readonly Plan[]; reasons?: readonly Reason[] };

function Texts({ plans = [], reasons = [] }: TextsProps) {
  const [hidden, setHidden] = useState(false);
  return (
    <I18nextProvider i18n={english}>
      <PlansAndReasons
        plans={plans}
        reasons={reasons}
        person={null}
        hidden={hidden}
        onHide={setHidden}
      />
    </I18nextProvider>
  );
}

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const button = () => screen.getByRole('button');
const headers = () => screen.getAllByRole('header').map(({ props }) => props.children as string);

// One clock for the file, as in one run of the app.
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());

it.each([
  ['one plan', { plans: [PLAN] }, ['Your plan']],
  ['several plans', { plans: [PLAN, PLAN] }, ['Your plans']],
  ['reasons alone', { reasons: [REASON] }, ['Your reasons']],
  ['both', { plans: [PLAN], reasons: [REASON] }, ['Your plan', 'Your reasons']],
])('hides and shows from one button on the first line, with %s', async (_, texts, labels) => {
  await render(<Texts {...texts} />);
  await pass(1_000);
  const line = button().parent;
  expect(line).toHaveTextContent(`${labels[0]}Hide`);
  expect(headers()).toEqual(labels);
  await touch(button());
  await pass(1_000);
  expect(button().parent).toBe(line);
  expect(line).toHaveTextContent('Your plans and reasonsShow');
  expect(headers()).toEqual(['Your plans and reasons']);
  expect(screen.root).toHaveTextContent('Your plans and reasonsShow');
  await touch(button());
  expect(headers()).toEqual(labels);
});

it('hides the texts for the two taps of a double tap, and shows them for a later one', async () => {
  await render(<Texts reasons={[REASON]} />);
  await pass(1_000);
  await touch(button());
  await pass(100);
  await touch(button());
  expect(screen.queryByText('Your reasons')).toBeNull();
  expect(button()).toHaveAccessibleName('Show my plans and reasons');
  await pass(500);
  await touch(button());
  expect(screen.getByText('Your reasons')).toBeOnTheScreen();
});

it('is 48 points high and wide at the least, on a line no higher than the label', async () => {
  await render(<Texts plans={[PLAN]} />);
  const line = button().parent;
  if (line === null) throw new Error('The button is not on a line.');
  const style = StyleSheet.flatten<ViewStyle>(button().props.style as ViewStyle) ?? {};
  const { lineHeight } = typography.sectionLabel;
  expect(heightOf(screen.getByRole('header'), 320, 1)).toBe(lineHeight);
  expect(heightOf(line, 320, 1)).toBe(lineHeight);
  expect(heightOf(button(), 320, 1) - 2 * Number(style.marginVertical)).toBe(48);
  expect(style.minWidth).toBe(48);
});

// What someone sees is what they say to a voice control.
it.each(supportedLanguages)('has its visible word in what is spoken, in %s', (language) => {
  const { t } = createI18n(language);
  for (const action of ['hide', 'show'] as const) {
    const word = t(`emergency.plansAndReasons.${action}`).toLowerCase();
    for (const part of ['plansAndReasons', 'personAlone'] as const)
      expect(t(`emergency.${part}.${action}Spoken`).toLowerCase()).toContain(word);
  }
  const all = t('emergency.plansReasonsAndPerson.hideSpoken').toLowerCase();
  expect(all).toContain(t('emergency.plansAndReasons.hide').toLowerCase());
});
