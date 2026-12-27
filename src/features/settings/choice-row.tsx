import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';

import type { IconProps } from '@/ui/icons/line-icon';
import { NavRow } from '@/ui/nav-row';
import { OptionSheet } from '@/ui/option-sheet';
import { useTheme } from '@/ui/theme-context';

type ChoiceRowProps<Choice extends string> = {
  label: string;
  accessibilityHint: string;
  icon: ComponentType<IconProps>;
  choices: readonly Choice[];
  labelOf: (choice: Choice) => string;
  // Null until the stored choice has been read.
  chosen: Choice | null;
  onChoose: (choice: Choice) => void;
};

// A setting with a few values: its row names the one in force, and opens the list of them.
export function ChoiceRow<Choice extends string>({
  label,
  accessibilityHint,
  icon,
  choices,
  labelOf,
  chosen,
  onChoose,
}: ChoiceRowProps<Choice>) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <NavRow
        label={label}
        icon={{ icon, color: colors.accentText }}
        value={chosen === null ? undefined : labelOf(chosen)}
        accessibilityHint={accessibilityHint}
        onPress={() => setOpen(true)}
      />
      <OptionSheet
        visible={open}
        title={label}
        closeLabel={t('onboarding.close')}
        options={choices.map((choice) => ({ key: choice, label: labelOf(choice) }))}
        selected={chosen}
        onSelect={onChoose}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
