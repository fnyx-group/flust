import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Pressable } from '@/ui/pressable';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type BusyActionProps = { onBusy: () => void };
type WriteActionProps = { onWrite: () => void };
type TalkActionProps = { onTalk: () => void; talkHint: string };

type QuickActionsProps = BusyActionProps & WriteActionProps & TalkActionProps;

// Three other ways through the moment, side by side.
export function QuickActions({ onBusy, onWrite, onTalk, talkHint }: QuickActionsProps) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <BusyAction onBusy={onBusy} />
      <WriteAction onWrite={onWrite} />
      <TalkAction wide onTalk={onTalk} talkHint={talkHint} />
    </View>
  );
}

// The exercises.
export function BusyAction({ onBusy }: BusyActionProps) {
  const { t } = useTranslation();
  return <QuickAction label={t('emergency.exercises.open')} onPress={onBusy} />;
}

// A note, which is offered with every plan and not only one that says to write.
export function WriteAction({ onWrite }: WriteActionProps) {
  const { t } = useTranslation();
  return <QuickAction label={t('emergency.writeNote')} onPress={onWrite} />;
}

// The help numbers, and the trusted person when there is one: the hint says which.
export function TalkAction({ onTalk, talkHint, wide }: TalkActionProps & { wide?: boolean }) {
  const { t } = useTranslation();
  return (
    <QuickAction
      caption={t('emergency.talkFor')}
      label={t('emergency.talk')}
      accessibilityLabel={t('emergency.darkThoughts')}
      accessibilityHint={talkHint}
      wide={wide}
      onPress={onTalk}
    />
  );
}

type QuickActionProps = {
  // Who the button is for, small, over its label.
  caption?: string;
  label: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  // Takes the room the others leave.
  wide?: boolean;
  onPress: () => void;
};

function QuickAction({
  caption,
  label,
  accessibilityLabel = label,
  accessibilityHint,
  wide = false,
  onPress,
}: QuickActionProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.action, wide && styles.wide, pressed && styles.pressed]}
    >
      <View style={styles.texts}>
        {caption !== undefined && <Text style={styles.caption}>{caption}</Text>}
        <Text style={styles.label}>{label}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    gap: spacing.s,
  },
  action: {
    minHeight: sizes.quickAction,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    // Three of them on a line of 320 points, the labels of the first two whole.
    paddingHorizontal: 12,
    paddingVertical: spacing.s,
    borderRadius: radii.button,
    backgroundColor: colors.surface,
  },
  wide: {
    flex: 1,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  texts: {
    flexShrink: 1,
    alignItems: 'center',
  },
  caption: {
    ...typography.caption,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  label: {
    ...typography.segment,
    lineHeight: 18,
    textAlign: 'center',
    color: colors.text,
  },
}));
