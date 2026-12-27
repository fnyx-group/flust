import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SupportIcon, WriteIcon, type Icon } from '@/ui/icons';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type WriteActionProps = { onWrite: () => void };
type TalkActionProps = { onTalk: () => void };

// Two other ways through the moment, side by side.
export function QuickActions({ onWrite, onTalk }: WriteActionProps & TalkActionProps) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <WriteAction onWrite={onWrite} />
      <TalkAction wide onTalk={onTalk} />
    </View>
  );
}

// A note, which is offered with every plan and not only one that says to write.
export function WriteAction({ onWrite }: WriteActionProps) {
  const { t } = useTranslation();
  return <QuickAction icon={WriteIcon} label={t('emergency.writeNote')} onPress={onWrite} />;
}

// The help numbers.
export function TalkAction({ onTalk, wide }: TalkActionProps & { wide?: boolean }) {
  const { t } = useTranslation();
  return (
    <QuickAction
      icon={SupportIcon}
      caption={t('emergency.talkFor')}
      label={t('emergency.talk')}
      accessibilityLabel={t('emergency.darkThoughts')}
      accessibilityHint={t('emergency.darkThoughtsHint')}
      wide={wide}
      onPress={onTalk}
    />
  );
}

type QuickActionProps = {
  icon: Icon;
  // Who the button is for, small, over its label.
  caption?: string;
  label: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  // Takes the room the other one leaves.
  wide?: boolean;
  onPress: () => void;
};

function QuickAction({
  icon: ActionIcon,
  caption,
  label,
  accessibilityLabel = label,
  accessibilityHint,
  wide = false,
  onPress,
}: QuickActionProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.action, wide && styles.wide, pressed && styles.pressed]}
    >
      <ActionIcon color={colors.text} size={sizes.iconSmall} />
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
    gap: spacing.s,
    paddingHorizontal: 14,
    paddingVertical: spacing.s,
    borderRadius: radii.pill,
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
  },
  caption: {
    ...typography.caption,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  label: {
    ...typography.segment,
    lineHeight: 18,
    color: colors.text,
  },
}));
