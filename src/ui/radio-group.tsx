import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { ChoiceCard, ChoiceIcon, ChoiceList } from '@/ui/choice';
import type { Icon } from '@/ui/icons';
import { typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export type RadioOption<K extends string> = { key: K; label: string; icon?: Icon };

type RadioGroupProps<K extends string> = {
  accessibilityLabel: string;
  options: readonly RadioOption<K>[];
  selected: K | null;
  onSelect: (key: K) => void;
  // A last choice that is not a fixed option, such as a ChoiceField.
  last?: ReactNode;
};

export function RadioGroup<K extends string>({
  accessibilityLabel,
  options,
  selected,
  onSelect,
  last,
}: RadioGroupProps<K>) {
  const styles = useStyles();
  return (
    <ChoiceList accessibilityLabel={accessibilityLabel}>
      {options.map(({ key, label, icon }) => (
        <ChoiceCard key={key} checked={key === selected} onPress={() => onSelect(key)}>
          {icon !== undefined && <ChoiceIcon icon={icon} />}
          <Text style={styles.label}>{label}</Text>
        </ChoiceCard>
      ))}
      {last}
    </ChoiceList>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  label: {
    ...typography.row,
    flex: 1,
    color: colors.text,
  },
}));
