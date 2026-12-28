import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/ui/button';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { useOverlaysHidden } from '@/ui/overlays';
import { Pressable } from '@/ui/pressable';
import { ScrollView } from '@/ui/scroll-view';
import { backdropOpacity, radii, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';

type ConfirmSheetProps = {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  // The confirmation deletes something, so it reads in the danger color.
  destructive?: boolean;
  // Once the sheet is gone from the screen, on iOS only, where a system dialog cannot show over a
  // sheet still closing.
  onDismissed?: () => void;
};

// Built like OptionSheet: a fade, a backdrop that cancels, and the escape gesture. Cancelling is
// the safe choice, so it is the primary button and comes first; confirming is a plain button.
// Screen readers skip the backdrop: the cancel button and the escape gesture already cancel, and
// a second "Cancel" would read as another choice. A long text, such as Google Play's disclosure at
// a large font size, scrolls between the title and the buttons, which always stay on screen. Its
// buttons open over the one just tapped, so a double tap there must not reach them.
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  destructive = false,
  onDismissed,
}: ConfirmSheetProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const hidden = useOverlaysHidden();
  const open = visible && !hidden;
  useIgnoreLateTaps(open);
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      onDismiss={onDismissed}
    >
      <View style={[styles.container, { paddingTop: insets.top + spacing.screen }]}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          accessibilityElementsHidden
          onPress={onCancel}
          style={styles.backdrop}
        />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={onCancel}
          style={[styles.sheet, { paddingBottom: insets.bottom + spacing.screen }]}
        >
          <ScrollView style={styles.text} contentContainerStyle={styles.textContent}>
            <Title type="heading">{title}</Title>
            {message !== undefined && <Text style={styles.message}>{message}</Text>}
          </ScrollView>
          <View style={styles.actions}>
            <Button label={cancelLabel} onPress={onCancel} />
            <Button
              variant={destructive ? 'destructive' : 'plain'}
              label={confirmLabel}
              onPress={onConfirm}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    opacity: backdropOpacity,
  },
  sheet: {
    flexShrink: 1,
    gap: spacing.l,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.screen,
    borderTopLeftRadius: radii.cardLarge,
    borderTopRightRadius: radii.cardLarge,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderColor: colors.separator,
  },
  text: {
    flexGrow: 0,
    flexShrink: 1,
  },
  textContent: {
    gap: spacing.l,
  },
  message: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  actions: {
    gap: spacing.xs,
    paddingTop: spacing.s,
  },
}));
