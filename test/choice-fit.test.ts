import {
  ACTION_IDS,
  REASON_IDS,
  RISK_MOMENT_IDS,
  URGE_TRIGGER,
  type PlanTrigger,
} from '@/domain/presets';
import { actionLabel, planCondition, reasonLabel } from '@/features/shared/preset-labels';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { sizes, spacing, typography } from '@/ui/theme';

import { fontOf, type FontFamily } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

type Type = { fontFamily: FontFamily; fontSize: number; letterSpacing: number };

// The narrowest screen that flust is drawn for.
const LINE = 320 - 2 * spacing.screen;
const CARD = LINE - 2 * spacing.choiceHorizontal;
const MARK = sizes.radio + spacing.m;

// Both platforms break a word that is wider than its line.
describe.each(supportedLanguages)('the words of the choices in %s', (language) => {
  const { t } = createI18n(language);
  const tooWide = (
    labels: readonly string[],
    scale: number,
    room: number,
    { fontFamily, fontSize, letterSpacing }: Type = typography.row,
  ) =>
    labels
      .flatMap((label) => label.split(' '))
      .filter(
        (word) =>
          (fontOf(fontFamily).width(word) * fontSize + word.length * letterSpacing) * scale > room,
      );
  const reasons = REASON_IDS.map((id) => reasonLabel(t, id));
  const actions = ACTION_IDS.map((id) => actionLabel(t, id));

  it('are whole in their cards at 2.0', () => {
    expect(tooWide([...reasons, ...actions], 2, CARD - MARK)).toEqual([]);
  });

  // The rows of the reasons and plans, at 2.0. A plan has its condition over its action.
  it('are whole in their list', () => {
    const row = LINE - sizes.chevron - spacing.rowGap;
    expect(tooWide(reasons, 2, row)).toEqual([]);
    const triggers: readonly PlanTrigger[] = [...RISK_MOMENT_IDS, URGE_TRIGGER];
    const conditions = triggers.map((trigger) =>
      t('onboarding.plan.ifSpoken', { condition: planCondition(t, trigger) }),
    );
    expect(tooWide(conditions, 2, row)).toEqual([]);
    expect(tooWide(actions, 2, row, typography.detail)).toEqual([]);
  });
});
