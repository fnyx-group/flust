import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Rank } from '@/domain/ranks';
import { SEAL_MARK_SHARE } from '@/features/ranks/large-emblem';
import { useMotion } from '@/features/shared/use-motion';
import { emblemLayers, type EmblemLayer } from '@/ui/emblem-drawing';
import { durations, eased, inDegrees } from '@/ui/motion';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { SealMark } from '@/ui/seal-mark';
import { sizes, spacing } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

// The most of the screen's height that the emblem takes, so that the text under it stays in view,
// over the buttons, on a small phone. Large text needs more of that height.
const HEIGHT_SHARE = 0.36;
const HEIGHT_SHARE_LARGE_TEXT = 0.2;

// The screen slides in first: a flower that opened meanwhile would be half open once in view.
const ARRIVAL_MS = 300;
const OPENING_MS = ARRIVAL_MS + durations.open;

// A part of the opening, from the moment the flower starts, in milliseconds.
const part = (start: number, end: number) => ({
  start: (ARRIVAL_MS + start) / OPENING_MS,
  end: (ARRIVAL_MS + end) / OPENING_MS,
});

// The outer petals leave last, close enough behind the inner ones to stay one flower.
const LAST_PETALS_AT = 120;
const APPEARED_AT = 250;

// The texts, from top to bottom, once most of the flower is open.
const TEXTS_AT = { marker: 440, name: 520, line: 600 } as const;

const AT_CONSTANT_SPEED = { toValue: 1, easing: Easing.linear, useNativeDriver: true } as const;

// From 0 to 1, at a constant speed: the flower and the texts each take their part of it. It plays
// once, when the screen opens. Anything that covers the screen meanwhile leaves it open, and so do a
// lock or a stay in the background.
export function useOpening(): Animated.Value {
  const motion = useMotion();
  const [opening] = useState(() => new Animated.Value(0));
  const played = useRef(false);
  useEffect(() => {
    if (motion === 'unknown') return;
    if (motion !== 'moving' || played.current) {
      opening.setValue(1);
      // The end of an opening that was stopped comes after this, with the value it had reached. The
      // end of a movement that takes no time comes last, with this one.
      if (played.current) Animated.timing(opening, { ...AT_CONSTANT_SPEED, duration: 0 }).start();
      return;
    }
    played.current = true;
    const animation = Animated.timing(opening, { ...AT_CONSTANT_SPEED, duration: OPENING_MS });
    animation.start();
    return () => animation.stop();
  }, [motion, opening]);
  return opening;
}

type AppearingProps = {
  opening: Animated.Value;
  text: keyof typeof TEXTS_AT;
  // What a screen reader says. It skips what is transparent, and must get everything at once: the
  // view around the text is never transparent, and speaks for it.
  label: string;
  header?: boolean;
  children: ReactNode;
};

export function Appearing({ opening, text, label, header = false, children }: AppearingProps) {
  return (
    <View accessible accessibilityRole={header ? 'header' : undefined} accessibilityLabel={label}>
      <Animated.View style={appearing(opening, text)}>{children}</Animated.View>
    </View>
  );
}

function appearing(opening: Animated.Value, text: keyof typeof TEXTS_AT) {
  const start = TEXTS_AT[text];
  return { opacity: opening.interpolate(eased(part(start, start + durations.fade), [0, 1])) };
}

type UnlockRevealProps = { rank: Rank; seal: boolean; opening: Animated.Value };

// The flower of the rank, which opens from its center. Decorative: the screen announces the rank in
// words.
export function UnlockReveal({ rank, seal, opening }: UnlockRevealProps) {
  const { circleColors } = useTheme();
  const { width, height } = useWindowDimensions();
  const heightShare = useLargeText() ? HEIGHT_SHARE_LARGE_TEXT : HEIGHT_SHARE;
  const size = Math.round(
    Math.min(sizes.unlockEmblem, width - 2 * spacing.screen, height * heightShare),
  );
  const { layers, strokeWidth } = emblemLayers({ ...rank, size });
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: opening.interpolate(eased(part(0, APPEARED_AT), [0, 1])) },
        ]}
      >
        {layers.map((layer, index) => (
          <Animated.View
            key={layer.share}
            style={[styles.centered, unfolding(opening, layer, index / (layers.length - 1))]}
          >
            <PetalsDrawing
              path={layer.path}
              strokeWidth={strokeWidth}
              color={circleColors[rank.circle]}
              size={size}
              share={layer.share}
            />
          </Animated.View>
        ))}
      </Animated.View>
      {seal && (
        <Animated.View style={[styles.centered, appearing(opening, 'marker')]}>
          <SealMark size={Math.round(size * SEAL_MARK_SHARE)} />
        </Animated.View>
      )}
    </View>
  );
}

// `order` goes from 0 for the inner petals to 1 for the outer ones.
function unfolding(opening: Animated.Value, { folded }: EmblemLayer, order: number) {
  const start = LAST_PETALS_AT * order;
  const moves = part(start, start + durations.open - LAST_PETALS_AT);
  const turn = (folded.turn * 180) / Math.PI;
  return {
    transform: [
      { rotate: opening.interpolate(inDegrees(eased(moves, [turn, 0]))) },
      { scale: opening.interpolate(eased(moves, [folded.scale, 1])) },
    ],
  };
}

const styles = StyleSheet.create({
  centered: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
