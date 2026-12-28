import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/ui/button';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { useOverlaysHidden } from '@/ui/overlays';
import { Pressable } from '@/ui/pressable';
import { RadioGroup, type RadioOption } from '@/ui/radio-group';
import { ScrollView } from '@/ui/scroll-view';
import { backdropOpacity, radii, spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';

type OptionSheetProps<K extends string> = {
  visible: boolean;
  title: string;
  closeLabel: string;
  options: readonly RadioOption<K>[];
  selected: K | null;
  onSelect: (key: K) => void;
  onClose: () => void;
};

// A fade keeps the motion small for people who reduce motion; the sheet itself does not move.
// VoiceOver cannot reach the backdrop behind a modal view, so the sheet has its own close button
// and answers the escape gesture. The options scroll on small screens and with large text.
export function OptionSheet<K extends string>({
  visible,
  title,
  closeLabel,
  options,
  selected,
  onSelect,
  onClose,
}: OptionSheetProps<K>) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const hidden = useOverlaysHidden();
  const open = visible && !hidden;
  useIgnoreLateTaps(open);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={onClose}
          style={styles.backdrop}
        />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[styles.sheet, { paddingBottom: insets.bottom + spacing.screen }]}
        >
          <Title type="heading">{title}</Title>
          <ScrollView style={styles.options}>
            <RadioGroup
              accessibilityLabel={title}
              options={options}
              selected={selected}
              onSelect={(key) => {
                onSelect(key);
                onClose();
              }}
            />
          </ScrollView>
          <Button variant="secondary" label={closeLabel} onPress={onClose} />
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
    maxHeight: '85%',
    gap: spacing.l,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.screen,
    borderTopLeftRadius: radii.cardLarge,
    borderTopRightRadius: radii.cardLarge,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderColor: colors.separator,
  },
  options: {
    flexGrow: 0,
    flexShrink: 1,
  },
}));
