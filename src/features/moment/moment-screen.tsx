import { useMemo } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { NightScreen } from '@/features/appearance/night-screen';
import { heartSize } from '@/features/emergency/breathing-drawing';
import { FullPetals } from '@/features/emergency/full-petals';
import { exerciseName } from '@/features/exercises/labels';
import { FlowerRoom } from '@/features/moment/flower-room';
import { TileDrawing } from '@/features/moment/tile-drawing';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { useSwell } from '@/features/shared/use-swell';
import { BackHeader } from '@/ui/back-header';
import { Pressable } from '@/ui/pressable';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { maxFontScale, pressedOpacity, radii, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { useTextScale } from '@/ui/use-text-scale';

const TILES = [
  { exercise: 'puzzle', route: '/moment-puzzle' },
  { exercise: 'senses', route: '/moment-senses' },
] as const;

// The most of a drawing over the name of its tile, for a wide screen.
const HIGHEST_DRAWING = 140;

// "Prendre un moment", from "Parcours": the breathing and two exercises of the urge screen, for any
// time. Dark in every theme, like what it opens: the flower only exists on the dark ground.
export function MomentScreen() {
  return (
    <NightScreen>
      <Moment />
    </NightScreen>
  );
}

function Moment() {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const goBack = useGoBack('/journey');
  // Side by side as long as the names have room. Large text takes the room of the drawings too.
  const large = useLargeText();
  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('moment.back')} title={t('moment.title')} intro onBack={goBack} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>{t('moment.subtitle')}</Text>
        <FlowerRoom opensTo={MOST_OPEN}>
          {(size) => <BreatheFlower size={size} onPress={() => router.push('/moment-breathing')} />}
        </FlowerRoom>
        {/* For the eyes: the flower is a button that says as much. */}
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.start}
        >
          {t('moment.start')}
        </Text>
        <View style={[styles.tiles, large && styles.stacked]}>
          {TILES.map(({ exercise, route }) => (
            <Tile
              key={exercise}
              exercise={exercise}
              large={large}
              onPress={() => router.push(route)}
            />
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

// How open the flower is while nobody breathes with it: never closed, never whole.
const MIDDLE_OPEN = 0.72;
const SWING = 0.2;
const MOST_OPEN = MIDDLE_OPEN + SWING;
// Where it rests, and stays with Reduce Motion on.
const REST_OPEN = 0.8;

// Four slow turns, a little more than a minute, like the wave of home.
const TURNS = 4;

// The native driver follows the wave in straight lines, short enough not to show.
const STEPS = Array.from({ length: 41 }, (_, step) => step / 40);
const REST_ANGLE = Math.asin((REST_OPEN - MIDDLE_OPEN) / SWING);
const OPENINGS = STEPS.map(
  (turn) => MIDDLE_OPEN + SWING * Math.sin(2 * Math.PI * turn + REST_ANGLE),
);

type BreatheFlowerProps = { size: number; onPress: () => void };

// The whole flower is the button. It moves to be looked at, and follows no rhythm.
function BreatheFlower({ size, onPress }: BreatheFlowerProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const phase = useSwell(TURNS);
  const open = useMemo(
    () => phase.interpolate({ inputRange: STEPS, outputRange: OPENINGS }),
    [phase],
  );
  const heart = heartSize(size, useTextScale(maxFontScale.breathingPhase));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('moment.breathe')}
      accessibilityHint={t('moment.breatheHint')}
      onPress={onPress}
      // Android would fade each part by itself, and show the petals through the heart.
      needsOffscreenAlphaCompositing
      style={({ pressed }) => [
        styles.flower,
        { width: size, height: size },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.petals}>
        <FullPetals size={size} open={open} />
      </View>
      <View style={[styles.heart, { width: heart, height: heart, borderRadius: heart / 2 }]}>
        <Text maxFontSizeMultiplier={maxFontScale.breathingPhase} style={styles.breathe}>
          {t('moment.breathe')}
        </Text>
      </View>
    </Pressable>
  );
}

type TileProps = {
  exercise: (typeof TILES)[number]['exercise'];
  large: boolean;
  onPress: () => void;
};

function Tile({ exercise, large, onPress }: TileProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const across = (width - 2 * spacing.screen - spacing.m) / 2;
  const name = exerciseName(t, exercise);
  const detail = t(`moment.${exercise}`);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, detail].join(', ')}
      accessibilityHint={exercise === 'puzzle' ? t('emergency.exercises.puzzle.hint') : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, !large && styles.beside, pressed && styles.pressed]}
    >
      {!large && (
        <TileDrawing
          exercise={exercise}
          width={across}
          height={Math.min(HIGHEST_DRAWING, Math.round((across * 2) / 3))}
        />
      )}
      <View style={styles.texts}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    flex: 1,
  },
  // At least as high as the screen: the flower takes the room left.
  content: {
    flexGrow: 1,
  },
  subtitle: {
    ...typography.paragraph,
    marginBottom: spacing.m,
    color: colors.textSecondary,
  },
  flower: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  petals: {
    position: 'absolute',
  },
  heart: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  breathe: {
    ...typography.quote,
    textAlign: 'center',
    color: colors.text,
  },
  start: {
    ...typography.paragraphSmall,
    marginTop: spacing.m,
    marginBottom: spacing.l,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.m,
  },
  stacked: {
    flexDirection: 'column',
  },
  tile: {
    overflow: 'hidden',
    borderRadius: radii.cardLarge,
    backgroundColor: colors.surface,
  },
  // As high as the other one, and as wide.
  beside: {
    flex: 1,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  texts: {
    gap: spacing.xxs,
    paddingHorizontal: spacing.l,
    paddingTop: spacing.m,
    paddingBottom: spacing.l,
  },
  name: {
    ...typography.cardTitle,
    color: colors.text,
  },
  detail: {
    ...typography.body,
    color: colors.textSecondary,
  },
}));
