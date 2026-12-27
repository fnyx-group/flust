import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, TextInput, View, type TextInputInstance } from 'react-native';

import { CheckIcon, type Icon } from '@/ui/icons';
import { useNestedField } from '@/ui/keyboard-screen';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

// The cards of a list where one choice can be made, each with a mark at its end: an empty ring, or
// a check on a disc. The mark shows the choice, so it never relies on color alone.
export function ChoiceList({
  accessibilityLabel,
  children,
}: {
  accessibilityLabel: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={styles.list}
    >
      {children}
    </View>
  );
}

type ChoiceCardProps = {
  // A checkbox where several choices can be made.
  role?: 'radio' | 'checkbox';
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
};

export function ChoiceCard({
  role = 'radio',
  checked,
  disabled,
  onPress,
  children,
}: ChoiceCardProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        checked && styles.checkedCard,
        pressed && styles.pressed,
      ]}
    >
      {children}
      <ChoiceMark checked={checked} />
    </Pressable>
  );
}

// The icon of a choice, before its name. Decoration, which large text takes the room of: a long word
// would break beside it on a small screen.
export function ChoiceIcon({ icon: ItemIcon }: { icon: Icon }) {
  const { colors } = useTheme();
  if (useLargeText()) return null;
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <ItemIcon color={colors.text} />
    </View>
  );
}

type ChoiceFieldProps = {
  label: string;
  value: string;
  maxLength: number;
  checked: boolean;
  onChangeText: (text: string) => void;
  accessibilityHint?: string;
  onFocus?: () => void;
  onBlur?: () => void;
};

// A last choice that the person writes. The field takes the whole card but its end, where a tap on
// the mark opens the keyboard too. Screen readers get the field alone.
export function ChoiceField({
  label,
  value,
  maxLength,
  checked,
  onChangeText,
  accessibilityHint,
  onFocus,
  onBlur,
}: ChoiceFieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const { box, handlers } = useNestedField(
    value,
    typography.row.fontSize,
    Platform.OS === 'ios' ? IOS_PADDING : spacing.rowVertical,
  );
  return (
    <View
      {...box}
      style={[
        styles.card,
        styles.fieldCard,
        checked && styles.checkedCard,
        focused && styles.focused,
      ]}
    >
      <TextInput
        ref={input}
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ selected: checked }}
        placeholder={label}
        placeholderTextColor={colors.textSecondary}
        value={value}
        maxLength={maxLength}
        onChangeText={onChangeText}
        onFocus={() => {
          setFocused(true);
          handlers.onFocus();
          onFocus?.();
        }}
        onBlur={() => {
          setFocused(false);
          handlers.onBlur();
          onBlur?.();
        }}
        onSelectionChange={handlers.onSelectionChange}
        multiline
        // As high as its text: a drag in it scrolls the screen.
        scrollEnabled={false}
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        selectionColor={colors.accent}
        style={[styles.input, Platform.OS === 'ios' && styles.iosInput]}
      />
      <Pressable
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        onPress={() => input.current?.focus()}
        style={styles.fieldEnd}
      >
        <ChoiceMark checked={checked} />
      </Pressable>
    </View>
  );
}

// A choice shows a check on a disc, or in its ring alone when it is outlined, as between the lines of
// a list.
export function ChoiceMark({
  checked,
  outlined = false,
}: {
  checked: boolean;
  outlined?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View
      style={[
        styles.mark,
        checked && styles.checkedMark,
        checked && !outlined && styles.filledMark,
      ]}
    >
      {checked && (
        <CheckIcon color={outlined ? colors.text : colors.background} size={sizes.iconSmall} />
      )}
    </View>
  );
}

const FOCUSED_BORDER = 1.7;
const IOS_PADDING = 18;

const useStyles = makeStyles(({ colors }) => ({
  list: {
    gap: spacing.s,
  },
  card: {
    minHeight: sizes.choice,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    paddingHorizontal: spacing.choiceHorizontal - FOCUSED_BORDER,
    paddingVertical: spacing.rowVertical - FOCUSED_BORDER,
    borderRadius: radii.choice,
    // Always there, so that nothing moves with the focus.
    borderWidth: FOCUSED_BORDER,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  checkedCard: {
    backgroundColor: colors.accentSurface,
  },
  focused: {
    borderColor: colors.accentText,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  // The field and the end of the card bring their own padding, so that a tap in it is theirs.
  fieldCard: {
    gap: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  input: {
    ...typography.row,
    flex: 1,
    minHeight: sizes.choice - 2 * FOCUSED_BORDER,
    paddingLeft: spacing.choiceHorizontal - FOCUSED_BORDER,
    paddingVertical: spacing.rowVertical,
    // Android only.
    textAlignVertical: 'center',
    color: colors.text,
  },
  // iOS starts a text of several lines at the top of its field: this padding centers one line.
  iosInput: {
    paddingVertical: IOS_PADDING,
  },
  fieldEnd: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingLeft: spacing.m,
    paddingRight: spacing.choiceHorizontal - FOCUSED_BORDER,
  },
  mark: {
    width: sizes.radio,
    height: sizes.radio,
    borderRadius: radii.pill,
    borderWidth: 1.3,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkedMark: {
    borderColor: colors.text,
  },
  filledMark: {
    backgroundColor: colors.text,
  },
}));
