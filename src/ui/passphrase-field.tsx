import type { Ref } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputInstance } from 'react-native';

import { colors, radii, sizes, spacing, typography } from '@/ui/theme';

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
export function PassphraseField({
  label,
  value,
  onChangeText,
  visible,
  accessibilityHint,
  onNext,
  ref,
}: PassphraseFieldProps) {
  return (
    <TextInput
      ref={ref}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      placeholder={label}
      placeholderTextColor={colors.textSecondary}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={!visible}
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
}

const styles = StyleSheet.create({
  input: {
    ...typography.bodyLarge,
    minHeight: sizes.row,
    paddingHorizontal: spacing.rowHorizontal,
    paddingVertical: spacing.s,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    color: colors.text,
  },
});
