import { useEffect, useRef } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { filterView, isTurnedOn, vpnStatus } from '@/domain/filter-state';
import { filterOffer } from '@/features/filter/filter-offer';
import { enableProblemText } from '@/features/filter/labels';
import { useAnnounceChange } from '@/features/filter/use-announce-change';
import { useEnableFilter } from '@/features/filter/use-enable-filter';
import { useFilterStatus } from '@/features/filter/use-filter-status';
import { drawingSize } from '@/features/onboarding/drawing-size';
import type { StepProps } from '@/features/onboarding/step-props';
import { StepLayout } from '@/features/onboarding/step-layout';
import { Button } from '@/ui/button';
import { DeviceIcon, FilterIcon, InfoIcon, LockIcon } from '@/ui/icons';
import { petalsPath, PETALS_BOX } from '@/ui/petals';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { RowGroup } from '@/ui/row-group';
import { SectionLabel } from '@/ui/section-label';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, PaleGround, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

const CAPTIONS = {
  on: 'onboarding.filter.on',
  later: 'onboarding.filter.later',
  // Turned on or not, flust could not confirm it.
  unknown: 'filter.status.unknown',
  unconfirmed: 'filter.status.unconfirmed',
} as const;

// Decoration, beside each text.
const ICONS = {
  'filter.blocks': FilterIcon,
  'filter.disclosure.text': InfoIcon,
  'filter.screenTime.what': FilterIcon,
  'filter.screenTime.privacy': LockIcon,
  'filter.screenTime.dialog': DeviceIcon,
} as const;

type FilterStepProps = Pick<StepProps, 'progress' | 'onBack' | 'onContinue'>;

// Presents the filter with what the platform asks to say in full, before the system's dialog, and
// lets it wait: Google Play's disclosure on Android
// (docs/decisions/0042-filter-onboarding-and-disclosure.md), and the notice about private browsing
// in Safari on iOS (docs/decisions/0057-ios-content-filter.md). Accepting is the
// affirmative action Google Play asks for; "Later" moves on with the filter off. The filter lives
// in its own module, apart from the onboarding answers, so it is not part of the draft.
export function FilterStep(props: FilterStepProps) {
  return (
    <PaleGround>
      <Filter {...props} />
    </PaleGround>
  );
}

function Filter({ progress, onBack, onContinue }: FilterStepProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const room = drawingSize(FLOWER, height, useLargeText());
  const flower = room === null ? null : Math.min(MOST_FLOWER, room);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { status, refresh } = useFilterStatus();
  const enabling = useEnableFilter(status, refresh);
  const on = isTurnedOn(status);
  const { disclosure, onboarding } = filterOffer();
  // Strict YouTube starts off, unless settings that cannot be read may say otherwise.
  const youtubeStrict = vpnStatus(status)?.youtubeStrict === null ? null : false;
  const { state } = filterView(status);
  const unsure = state === 'unknown' || state === 'unconfirmed';
  const captionKey = on ? 'on' : unsure ? state : 'later';
  const caption = t(CAPTIONS[captionKey]);
  useAnnounceChange(state === 'checking' ? null : captionKey, caption);

  // In the place of the caption, which ends the content, and not in the footer: the buttons stay
  // where they are, at any text size. It may then be below what a small screen shows.
  const { awaitingAnswer } = enabling;
  useEffect(() => {
    if (awaitingAnswer) scrollRef.current?.scrollToEnd({ animated: false });
  }, [awaitingAnswer]);

  // Apple may never answer: the person can leave the step meanwhile. "Back" keeps the request, and
  // the step says that it waits when it is opened again. "Later" takes the wish back.
  const staying = enabling.busy && !awaitingAnswer;

  // The answer may have come since the button was drawn: the step then stays, and says how it ends.
  function later() {
    if (enabling.withdraw()) onContinue();
  }

  return (
    <StepLayout
      scrollRef={scrollRef}
      drawing={flower === null ? null : <FilterFlower size={flower} />}
      progress={progress}
      title={t(onboarding.title)}
      subtitle={t(onboarding.subtitle)}
      onBack={onBack}
      backDisabled={staying}
      action={
        on
          ? { label: t('onboarding.continue'), onPress: onContinue }
          : {
              label: t(disclosure.accept),
              onPress: () => void enabling.accept(youtubeStrict),
              disabled: enabling.busy,
            }
      }
      footer={
        <>
          {enabling.notice !== null && (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
              {enableProblemText(t, enabling.notice)}
            </Text>
          )}
          {!on && (
            <Button
              variant="plain"
              label={t('filter.disclosure.later')}
              disabled={staying}
              onPress={later}
            />
          )}
        </>
      }
    >
      <View style={styles.section}>
        <SectionLabel color={colors.text}>{t('onboarding.filter.label')}</SectionLabel>
        <RowGroup>
          {onboarding.text.map((key) => {
            const RowIcon = ICONS[key];
            return (
              <View key={key} style={styles.row}>
                <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                  <RowIcon color={colors.text} />
                </View>
                <Text style={styles.text}>{t(key)}</Text>
              </View>
            );
          })}
        </RowGroup>
        <Text accessibilityLiveRegion="polite" style={styles.caption}>
          {awaitingAnswer ? t('filter.screenTime.asked') : caption}
        </Text>
      </View>
    </StepLayout>
  );
}

// Smaller than in the mock-up: the texts under it must be read before accepting. On Android they
// hold the disclosure that Google asks for, so it is smaller again there.
const FLOWER = { most: 112, least: Platform.OS === 'android' ? 64 : 80 } as const;
const MOST_FLOWER = Platform.OS === 'android' ? 80 : FLOWER.most;

const FLOWER_PATH = petalsPath({
  lobes: 7,
  lines: 32,
  inner: 0.42,
  outer: 0.96,
  twist: 0.258,
  turn: 0,
});

// A flower around the shield. The same whether the filter is on or not: the line under the texts
// says it.
function FilterFlower({ size }: { size: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.flower}
    >
      <PetalsDrawing
        path={FLOWER_PATH}
        strokeWidth={(0.94 * PETALS_BOX) / 260}
        color={colors.accentText}
        size={size}
      />
      <View style={styles.shield}>
        <FilterIcon color={colors.text} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flower: {
    alignItems: 'center',
  },
  shield: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    gap: spacing.m,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.rowGap,
    paddingVertical: spacing.rowVertical,
  },
  text: {
    ...typography.paragraph,
    flex: 1,
    color: colors.text,
  },
  caption: {
    ...typography.body,
    color: colors.textSecondary,
  },
  notice: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
}));
