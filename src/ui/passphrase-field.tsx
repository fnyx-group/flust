import type { Ref } from 'react';
import { Platform, Text, View, type TextInputInstance } from 'react-native';

import { IconButton } from '@/ui/icon-button';
import { HiddenIcon, ShownIcon } from '@/ui/icons';
import { TextField } from '@/ui/text-field';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type PassphraseFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  // Shown in clear while the person checks what they typed.
  visible: boolean;
  // The button at the end of the field shows it or hides it, and says which.
  toggle: { label: string; onPress: () => void };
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
  toggle,
  accessibilityHint,
  onNext,
  ref,
}: PassphraseFieldProps) {
  const styles = useStyles();
  const ios = Platform.OS === 'ios';
  // The same tree whether shown or not, so that showing never takes the focus from the field.
  return (
    <TextField
      ref={ref}
      label={label}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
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
      end={
        <View style={styles.toggle}>
          <IconButton
            variant="bare"
            icon={visible ? ShownIcon : HiddenIcon}
            accessibilityLabel={toggle.label}
            onPress={toggle.onPress}
          />
        </View>
      }
    >
      {ios && visible && value.length > 0 && (
        <Text selectable={false} style={styles.shown}>
          {value}
        </Text>
      )}
    </TextField>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  toggle: {
    paddingRight: spacing.xs,
  },
  shown: {
    ...typography.bodyLarge,
    paddingHorizontal: spacing.fieldHorizontal,
    color: colors.text,
  },
}));
