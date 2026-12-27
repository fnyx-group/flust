import type { Ref } from 'react';
import { Platform, Text, TextInput, View, type TextInputInstance } from 'react-native';

import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type PassphraseFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  // Shown in clear while the person checks what they typed.
  visible: boolean;
  accessibilityHint?: string;
  // Set on a field followed by another: the keyboard's key then moves to it.
  onNext?: () => void;
  ref?: Ref<TextInputInstance>;
};

// A passphrase stays out of the keyboard's suggestions and of autofill: it is the only way into a
// backup, and a keyboard keeps what it learns. Pasting stays possible.
//
// On Android, a shown field is a visible password, which keyboards do not learn from. On iOS the
// field stays secure even when shown: iOS gives a secure field the system keyboard only, never a
// keyboard of another app, and the system keyboard does not learn from it. The passphrase then
// shows under the field, as text that cannot be selected or copied. A secure field of iOS also
// replaces its whole content with the first key typed after it lost the focus, shown or not
// (docs/decisions/0054-encrypted-backup.md).
export function PassphraseField({
  label,
  value,
  onChangeText,
  visible,
  accessibilityHint,
  onNext,
  ref,
}: PassphraseFieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const ios = Platform.OS === 'ios';
  const input = (
    <TextInput
      ref={ref}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      placeholder={label}
      placeholderTextColor={colors.textSecondary}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={ios || !visible}
      // Android keyboards learn from a shown field unless it is a visible password.
      keyboardType={visible && Platform.OS === 'android' ? 'visible-password' : 'default'}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      importantForAutofill="no"
      spellCheck={false}
      textContentType="none"
      returnKeyType={onNext === undefined ? 'done' : 'next'}
      submitBehavior={onNext === undefined ? 'blurAndSubmit' : 'submit'}
      onSubmitEditing={onNext}
      selectionColor={colors.accent}
      style={styles.input}
    />
  );
  if (!ios) return input;
  // The same tree whether shown or not, so that showing never takes the focus from the field.
  return (
    <View style={styles.group}>
      {input}
      {visible && value.length > 0 && (
        <Text selectable={false} style={styles.shown}>
          {value}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  input: {
    ...typography.bodyLarge,
    minHeight: sizes.row,
    paddingHorizontal: spacing.rowHorizontal,
    paddingVertical: spacing.s,
    borderRadius: radii.card,
    borderWidth: 1.5,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  group: {
    gap: spacing.xs,
  },
  shown: {
    ...typography.bodyLarge,
    paddingHorizontal: spacing.rowHorizontal,
    color: colors.text,
  },
}));
