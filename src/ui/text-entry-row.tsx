import { TextInput, View } from 'react-native';

import { PlusIcon } from '@/ui/icons/plus-icon';
import { RadioMark } from '@/ui/radio-group';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type TextEntryRowProps = {
  label: string;
  value: string;
  maxLength: number;
  onChangeText: (text: string) => void;
  accessibilityHint?: string;
  // Set when the row is one choice among radio options: it then shows whether it is chosen.
  selected?: boolean;
  // Drawn inside another card, such as the last row of a radio group, instead of as its own.
  embedded?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
};

export function TextEntryRow({
  label,
  value,
  maxLength,
  onChangeText,
  accessibilityHint,
  selected,
  embedded = false,
  onFocus,
  onBlur,
}: TextEntryRowProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.row, !embedded && styles.card]}>
      {selected === undefined ? (
        <PlusIcon color={colors.textSecondary} />
      ) : (
        <RadioMark checked={selected} />
      )}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={selected === undefined ? undefined : { selected }}
        placeholder={label}
        placeholderTextColor={colors.textSecondary}
        value={value}
        maxLength={maxLength}
        onChangeText={onChangeText}
        onFocus={onFocus}
        onBlur={onBlur}
        multiline
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        selectionColor={colors.accent}
        style={styles.input}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
    paddingHorizontal: spacing.rowHorizontal,
    paddingVertical: spacing.s,
  },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  input: {
    ...typography.bodyLarge,
    flex: 1,
    minHeight: sizes.touchTarget,
    paddingVertical: 10,
    color: colors.text,
  },
}));
