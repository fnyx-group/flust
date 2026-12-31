import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { helpRegionFor } from '@/domain/help-resources';
import { NightScreen } from '@/features/appearance/night-screen';
import { useAnnounceChange } from '@/features/filter/use-announce-change';
import { deviceRegion } from '@/features/help/device-region';
import { useGoBack } from '@/features/navigation/use-go-back';
import { LEAST_WAVE, ReadWave } from '@/features/reads/read-wave';
import { usePages } from '@/features/reads/use-pages';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { CloseIcon } from '@/ui/icons';
import { MoreRow } from '@/ui/more-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';
import { useLargeText } from '@/ui/use-large-text';

// Each text, the wave over it, and the name of the part that opens under it.
const READS = [
  { id: 'habit', wave: 'calms', more: 'known' },
  { id: 'perfection', wave: 'opens', more: 'known' },
  { id: 'urge', wave: 'passes', more: 'known' },
  { id: 'therapy', wave: 'level', more: 'inFrance' },
] as const;

// "À lire", from "Parcours": four short texts to turn like pages. Nothing is kept, not even where the
// person stopped (docs/decisions/0076-short-texts.md).
export function ReadsScreen() {
  return (
    <NightScreen>
      <Reads />
    </NightScreen>
  );
}

function Reads() {
  const styles = useStyles();
  const { t } = useTranslation();
  const leave = useGoBack('/journey');
  const { page, width, height, turnTo, pager } = usePages(READS.length);
  // The places to go are in France.
  const [inFrance] = useState(() => helpRegionFor(deviceRegion()) === 'FR');
  const last = page === READS.length - 1;
  const place = { current: page + 1, total: READS.length };
  const spokenPlace = t('reads.positionSpoken', place);
  const title = t(`reads.texts.${READS[page]?.id ?? 'habit'}.title`);
  // The focus of a screen reader stays on the button, or on nothing after a swipe.
  useAnnounceChange(String(page), [spokenPlace, title].join(', '), { onAndroid: true });

  return (
    <Screen bottomInset>
      <View style={styles.header}>
        <IconButton accessibilityLabel={t('reads.close')} icon={CloseIcon} onPress={leave} />
        <Text accessibilityLabel={spokenPlace} style={styles.position}>
          {t('reads.position', place)}
        </Text>
      </View>
      <ScrollView {...pager} testID="reads" style={styles.pager}>
        {READS.map((read, index) => (
          <View
            key={read.id}
            accessibilityElementsHidden={index !== page}
            importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}
            style={{ width }}
          >
            <Read read={read} room={height} inView={index === page} inFrance={inFrance} />
          </View>
        ))}
      </ScrollView>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.dots}
      >
        {READS.map(({ id }, index) => (
          <View key={id} style={[styles.dot, index === page && styles.dotHere]} />
        ))}
      </View>
      <Button
        label={last ? t('reads.finish') : t('reads.next')}
        onPress={last ? leave : () => turnTo(page + 1)}
      />
    </Screen>
  );
}

type ReadProps = {
  read: (typeof READS)[number];
  // The height that a text has without scrolling.
  room: number;
  inView: boolean;
  inFrance: boolean;
};

function Read({ read: { id, wave, more }, room, inView, inFrance }: ReadProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  // Large text takes the room of the wave.
  const large = useLargeText();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      {!large && <ReadWave name={wave} inView={inView} />}
      <View style={!large && { minHeight: Math.min(TEXT_ROOM, Math.max(0, room - LEAST_WAVE)) }}>
        <Title type="screenTitle" announced={false}>
          {t(`reads.texts.${id}.title`)}
        </Title>
        <Text style={styles.body}>{t(`reads.texts.${id}.body`)}</Text>
        {(more === 'known' || inFrance) && (
          <RowGroup>
            <MoreRow label={t(`reads.${more}`)} texts={[t(`reads.texts.${id}.more`)]} />
          </RowGroup>
        )}
      </View>
    </ScrollView>
  );
}

// The height of the longest text, closed, on a screen 390 points wide (test/reads-fit.test.ts): the
// titles are then at the same height from one page to the next. A low screen has less, so that this
// alone never makes it scroll.
export const TEXT_ROOM = 352;

const DOT = 7;
const DOT_HERE = 22;

const useStyles = makeStyles(({ colors }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  position: {
    ...typography.textButton,
    color: colors.textSecondary,
  },
  // Over the padding of the screen, for the pages and the waves to go to its edges.
  pager: {
    flex: 1,
    marginHorizontal: -spacing.screen,
  },
  // At least as high as the page, for the wave to take the room left.
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
  },
  body: {
    ...typography.prose,
    marginTop: spacing.m,
    marginBottom: spacing.l,
    color: colors.text,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.s,
    paddingTop: spacing.m,
    paddingBottom: spacing.l,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radii.pill,
    backgroundColor: colors.panel,
  },
  dotHere: {
    width: DOT_HERE,
    backgroundColor: colors.accent,
  },
}));
