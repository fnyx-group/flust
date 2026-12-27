import {
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from 'react';
import { Pressable, Text, TextInput, View, type TextInputInstance } from 'react-native';

import type { Icon } from '@/ui/icons';
import { useNestedField } from '@/ui/keyboard-screen';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type TextFieldProps = Omit<ComponentProps<typeof TextInput>, 'style' | 'accessibilityLabel'> & {
  // Read by screen readers.
  accessibilityLabel: string;
  // Over the field. A field without one says what it is for in its placeholder.
  label?: string;
  icon?: Icon;
  // At the end of the field, in its outline, such as a button.
  end?: ReactNode;
  // Under the field, as part of it.
  children?: ReactNode;
  ref?: Ref<TextInputInstance>;
};

// A field in its outline, with its label above. The outline gets the violet of text and a second
// width while the field has the focus.
export function TextField({
  accessibilityLabel,
  label,
  icon: FieldIcon,
  end,
  children,
  onFocus,
  onBlur,
  onSelectionChange,
  onPressIn,
  ref,
  ...input
}: TextFieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const field = useRef<TextInputInstance>(null);
  const { box, handlers } = useNestedField(
    input.value ?? '',
    typography.bodyLarge.fontSize,
    spacing.fieldVertical,
  );
  useImperativeHandle(ref, () => field.current as TextInputInstance);
  return (
    <View style={styles.field}>
      {label !== undefined && (
        <Text importantForAccessibility="no" accessibilityElementsHidden style={styles.label}>
          {label}
        </Text>
      )}
      <View {...box} style={[styles.box, focused && styles.focused]}>
        {FieldIcon !== undefined && (
          <Pressable
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            onPress={() => field.current?.focus()}
            style={styles.icon}
          >
            <FieldIcon color={colors.accentText} />
          </Pressable>
        )}
        <TextInput
          ref={field}
          accessibilityLabel={accessibilityLabel}
          placeholderTextColor={colors.textSecondary}
          selectionColor={colors.accent}
          {...input}
          onFocus={(event) => {
            setFocused(true);
            handlers.onFocus();
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            handlers.onBlur();
            onBlur?.(event);
          }}
          onPressIn={(event) => {
            handlers.onPressIn();
            onPressIn?.(event);
          }}
          onSelectionChange={(event) => {
            handlers.onSelectionChange(event);
            onSelectionChange?.(event);
          }}
          style={[styles.input, end !== undefined && styles.besideEnd]}
        />
        {end}
      </View>
      {children}
    </View>
  );
}

const FOCUSED_BORDER = 1.7;

const useStyles = makeStyles(({ colors }) => ({
  field: {
    gap: spacing.fieldLabel,
  },
  label: {
    ...typography.sectionLabel,
    color: colors.text,
  },
  // Both borders take the same room, so that nothing moves with the focus.
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: FOCUSED_BORDER - 1,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  focused: {
    margin: 0,
    borderWidth: FOCUSED_BORDER,
    borderColor: colors.accentText,
    backgroundColor: colors.panel,
  },
  icon: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingLeft: spacing.fieldHorizontal,
  },
  besideEnd: {
    paddingRight: 0,
  },
  // The input fills its outline, but for the icon, which opens the keyboard too.
  input: {
    ...typography.bodyLarge,
    flex: 1,
    minHeight: sizes.field - 2 * FOCUSED_BORDER,
    paddingHorizontal: spacing.fieldHorizontal,
    paddingVertical: spacing.fieldVertical,
    color: colors.text,
  },
}));
