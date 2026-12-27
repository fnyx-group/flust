import { StyleSheet, Text, View } from 'react-native';

import { ChoiceCard } from '@/ui/choice';
import type { Icon } from '@/ui/icons';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type CheckItem<K extends string> = { key: K; label: string; icon: Icon; selected: boolean };

type CheckListProps<K extends string> = {
  items: readonly CheckItem<K>[];
  onToggle: (key: K) => void;
};

// Cards that select several options at once, so screen readers announce them as checkboxes. The
// icon is decoration, and the mark at the end shows the choice. Large text takes the room of the
// icon, or a long word would break on a small screen.
export function CheckList<K extends string>({ items, onToggle }: CheckListProps<K>) {
  const { colors } = useTheme();
  const styles = useStyles();
  const icons = !useLargeText();
  return (
    <View style={layout.list}>
      {items.map(({ key, label, icon: ItemIcon, selected }) => (
        <ChoiceCard key={key} role="checkbox" checked={selected} onPress={() => onToggle(key)}>
          {icons && (
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <ItemIcon color={colors.text} />
            </View>
          )}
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
