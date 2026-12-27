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
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type TextFieldProps = Omit<ComponentProps<typeof TextInput>, 'style' | 'accessibilityLabel'> & {
  // Read by screen readers.
  accessibilityLabel: string;
  // Over the field. A field without one says what it is for in its placeholder.
  label?: string;
  icon?: Icon;
  // For a text of several lines.
  tall?: boolean;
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
  tall = false,
  children,
  onFocus,
  onBlur,
  ref,
  ...input
}: TextFieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const field = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => field.current as TextInputInstance);
  return (
    <View style={styles.field}>
      {label !== undefined && (
        <Text importantForAccessibility="no" accessibilityElementsHidden style={styles.label}>
          {label}
        </Text>
      )}
      <View style={[styles.box, focused && styles.focused]}>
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
          textAlignVertical={tall ? 'top' : undefined}
          {...input}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, tall && styles.tall]}
        />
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
  // The input fills its outline, but for the icon, which opens the keyboard too.
  input: {
    ...typography.bodyLarge,
    flex: 1,
    minHeight: sizes.field - 2 * FOCUSED_BORDER,
    paddingHorizontal: spacing.fieldHorizontal,
    paddingVertical: spacing.fieldVertical,
    color: colors.text,
  },
  tall: {
    ...typography.paragraph,
    minHeight: sizes.fieldTall - 2 * FOCUSED_BORDER,
  },
}));
