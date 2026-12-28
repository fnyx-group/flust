import { StyleSheet, Text, View } from 'react-native';

import { ChoiceCard } from '@/ui/choice';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type CheckItem<K extends string> = { key: K; label: string; selected: boolean };

type CheckListProps<K extends string> = {
  items: readonly CheckItem<K>[];
  onToggle: (key: K) => void;
};

// Cards that select several options at once, so screen readers announce them as checkboxes. The
// mark at the end shows the choice.
export function CheckList<K extends string>({ items, onToggle }: CheckListProps<K>) {
  const styles = useStyles();
  return (
    <View style={layout.list}>
      {items.map(({ key, label, selected }) => (
        <ChoiceCard key={key} role="checkbox" checked={selected} onPress={() => onToggle(key)}>
          <Text style={styles.label}>{label}</Text>
        </ChoiceCard>
      ))}
    </View>
  );
}

const layout = StyleSheet.create({
  list: {
    gap: spacing.s,
  },
});

const useStyles = makeStyles(({ colors }) => ({
  label: {
    ...typography.row,
    flex: 1,
    color: colors.text,
  },
}));
