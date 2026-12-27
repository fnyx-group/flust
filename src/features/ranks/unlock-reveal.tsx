import { useEffect, useState } from 'react';
import { Animated, Easing, useWindowDimensions } from 'react-native';

import type { Rank } from '@/domain/ranks';
import { LargeEmblem } from '@/features/ranks/large-emblem';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { sizes, spacing } from '@/ui/theme';
import { useLargeText } from '@/ui/use-large-text';

const DURATION_MS = 900;
// The most of the screen's height that the emblem takes, so that the text under it stays in view,
// over the buttons, on a small phone. Large text needs more of that height.
const HEIGHT_SHARE = 0.36;
const HEIGHT_SHARE_LARGE_TEXT = 0.2;

// One value from 0 to 1 drives the whole reveal: the emblem, then the text.
// Until the reduce motion setting is read, everything stays hidden, so nothing moves and then
// jumps. With reduce motion on, the final state shows at once.
export function useRevealProgress(): Animated.Value {
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion === null) return;
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, progress]);
  return progress;
}

export function revealTextStyle(progress: Animated.Value) {
  return {
    opacity: progress.interpolate({ inputRange: [0.5, 1], outputRange: [0, 1] }),
    transform: [
      { translateY: progress.interpolate({ inputRange: [0.5, 1], outputRange: [8, 0] }) },
    ],
  };
}

type UnlockRevealProps = { rank: Rank; seal: boolean; progress: Animated.Value };

// Decorative: the screen announces the rank in words.
export function UnlockReveal({ rank, seal, progress }: UnlockRevealProps) {
  const { width, height } = useWindowDimensions();
  const share = useLargeText() ? HEIGHT_SHARE_LARGE_TEXT : HEIGHT_SHARE;
  const size = Math.min(sizes.unlockEmblem, width - 2 * spacing.screen, height * share);
  const opacity = progress.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1] });
  const scale = progress.interpolate({ inputRange: [0, 0.7], outputRange: [0.85, 1] });
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ opacity, transform: [{ scale }] }}
    >
      <LargeEmblem rank={rank} unlocked sealed={seal} size={size} />
    </Animated.View>
  );
}
