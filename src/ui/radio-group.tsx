import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { ChoiceCard, ChoiceList } from '@/ui/choice';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export type RadioOption<K extends string> = {
  key: K;
  label: string;
  // What the choice is, under its label.
  detail?: string;
};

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
      {options.map(({ key, label, detail }) => (
        <ChoiceCard key={key} checked={key === selected} onPress={() => onSelect(key)}>
          <View style={styles.texts}>
            <Text style={styles.label}>{label}</Text>
            {detail !== undefined && <Text style={styles.detail}>{detail}</Text>}
          </View>
        </ChoiceCard>
      ))}
      {last}
    </ChoiceList>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  texts: {
    flex: 1,
    gap: spacing.xxs,
  },
  label: {
    ...typography.row,
    color: colors.text,
  },
  detail: {
    ...typography.detail,
    color: colors.textSecondary,
  },
}));
