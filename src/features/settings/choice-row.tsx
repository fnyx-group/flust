import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Icon } from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { OptionSheet } from '@/ui/option-sheet';

type ChoiceRowProps<Choice extends string> = {
  label: string;
  accessibilityHint: string;
  icon: Icon;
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
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <NavRow
        label={label}
        icon={icon}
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
