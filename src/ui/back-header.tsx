import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/ui/icon-button';
import { BackIcon } from '@/ui/icons';
import { ScreenTitle } from '@/ui/screen-title';
import { spacing } from '@/ui/theme';

type BackHeaderProps = {
  backLabel: string;
  onBack: () => void;
  title?: string;
  // The screen starts with a line of text, which belongs to the title: closer to it than a block.
  intro?: boolean;
  disabled?: boolean;
  // An action on the right, such as a save button.
  action?: ReactNode;
};

// The back button and any action on one row, the title under them.
export function BackHeader({
  backLabel,
  onBack,
  title,
  intro = false,
  disabled,
  action,
}: BackHeaderProps) {
  return (
    <View style={[styles.header, intro && styles.close, title === undefined && styles.alone]}>
      <View style={styles.row}>
        <IconButton
          accessibilityLabel={backLabel}
          icon={BackIcon}
          disabled={disabled}
          onPress={onBack}
        />
        {action}
      </View>
      {title !== undefined && <ScreenTitle>{title}</ScreenTitle>}
    </View>
  );
}

const styles = StyleSheet.create({
  // The button is higher than its icon, which leaves room of its own over the title.
  header: {
    gap: spacing.underHeader,
    marginBottom: spacing.xl,
  },
  // Under it, what goes with the title.
  close: {
    marginBottom: spacing.s,
  },
  // Under it, the title itself, which scrolls.
  alone: {
    marginBottom: spacing.underHeader,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
});
