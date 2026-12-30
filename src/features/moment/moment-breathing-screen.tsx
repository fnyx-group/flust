import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { RHYTHM_IDS, type RhythmId } from '@/domain/breathing';
import { Breath } from '@/features/emergency/breathing-guide';
import { useRhythm } from '@/features/emergency/use-rhythm';
import { FlowerRoom } from '@/features/moment/flower-room';
import { MomentFrame } from '@/features/moment/moment-frame';
import { useStorage } from '@/features/storage/storage-context';
import { ScrollView } from '@/ui/scroll-view';
import { SegmentedControl } from '@/ui/segmented-control';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';

export function MomentBreathingScreen() {
  return (
    <MomentFrame>
      <Breathing />
    </MomentFrame>
  );
}

// The flower of the urge screen, with the same rhythm: one chosen here is the one there too. There is
// room for the three of them, where the urge screen has a sheet.
function Breathing() {
  const styles = useStyles();
  const { t } = useTranslation();
  const { rhythm, choose } = useRhythm(useStorage().settings);
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Title type="heading" centered>
        {t('moment.breathe')}
      </Title>
      <FlowerRoom opensTo={1}>{(size) => <Breath rhythm={rhythm} size={size} />}</FlowerRoom>
      <View style={styles.rhythm}>
        <SegmentedControl
          accessibilityLabel={t('emergency.rhythm.title')}
          options={RHYTHM_IDS.map((key) => ({ key, label: t(`moment.rhythms.names.${key}`) }))}
          selected={rhythm.id}
          onSelect={choose}
        />
        <RhythmDetail shown={rhythm.id} />
      </View>
    </ScrollView>
  );
}

// Every line has its place side by side, the one that shows first, and the others out of sight. The row is
// then as high as the highest from the start, so that the flower keeps its size from one rhythm to the
// next, whatever the size of the text.
function RhythmDetail({ shown }: { shown: RhythmId }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const others = RHYTHM_IDS.filter((id) => id !== shown);
  return (
    <View style={styles.details}>
      {[shown, ...others].map((id) => (
        <Text
          key={id}
          accessibilityElementsHidden={id !== shown}
          importantForAccessibility={id === shown ? 'auto' : 'no-hide-descendants'}
          style={[styles.detail, id !== shown && styles.unseen]}
        >
          {t(`moment.rhythms.details.${id}`)}
        </Text>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: spacing.m,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  rhythm: {
    gap: spacing.m,
  },
  details: {
    flexDirection: 'row',
    overflow: 'hidden',
  },
  detail: {
    ...typography.paragraphSmall,
    flexShrink: 0,
    width: '100%',
    textAlign: 'center',
    color: colors.textSecondary,
  },
  unseen: {
    opacity: 0,
  },
}));
