import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';

import { isLateTap } from '@/ui/late-taps';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLatest } from '@/ui/use-latest';

const THUMB = 28;
const TRACK = 6;

// The finger goes this far sideways before the thumb follows, and this far up or down for the scroll
// to take it, in points.
const SIDEWAYS = 4;
const SCROLLS = 12;

// Longer than any tap: a finger put down slowly counts too.
const LONGEST_TAP_MS = 5_000;

type NumberSliderProps = {
  label: string;
  value: number;
  // The scale goes from 0 to this number, one by one.
  most: number;
  // The value for a screen reader, such as "7 out of 10".
  spokenValue: string;
  // At each end, under the track.
  ends: readonly [least: string, most: string];
  onChange: (value: number) => void;
  // To find the gestures in a test.
  testID?: string;
};

// A whole number, chosen by a drag or a tap on the track. A screen reader changes it one by one, by
// swiping up or down. It must be inside a GestureHandlerRootView that also holds the scroll around
// it: a drag that has started then belongs to the slider.
export function NumberSlider({
  label,
  value,
  most,
  spokenValue,
  ends,
  onChange,
  testID = 'slider',
}: NumberSliderProps) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const late = useRef(false);
  const valueRef = useLatest(value);

  function change(to: number) {
    const next = Math.min(most, Math.max(0, Math.round(to)));
    if (next === valueRef.current) return;
    valueRef.current = next;
    onChange(next);
  }
  function follow(x: number) {
    if (width > THUMB) change(((x - THUMB / 2) / (width - THUMB)) * most);
  }

  const drag = usePanGesture({
    testID: `${testID}-drag`,
    disableReanimated: true,
    activeOffsetX: [-SIDEWAYS, SIDEWAYS],
    failOffsetY: [-SCROLLS, SCROLLS],
    onUpdate: ({ x }) => follow(x),
  });
  // The second tap of a double tap must not choose a number (src/ui/late-taps.ts).
  const tap = useTapGesture({
    testID: `${testID}-tap`,
    disableReanimated: true,
    maxDuration: LONGEST_TAP_MS,
    // A finger that scrolls from here chooses nothing as it leaves.
    maxDistance: SCROLLS,
    onBegin: () => {
      late.current = isLateTap();
    },
    onActivate: ({ x }) => {
      if (!late.current) follow(x);
    },
  });
  const gesture = useCompetingGestures(drag, tap);

  const share = value / most;
  return (
    <View>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max: most, now: value, text: spokenValue }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === 'increment') change(valueRef.current + 1);
            if (actionName === 'decrement') change(valueRef.current - 1);
          }}
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          style={styles.slider}
        >
          <View style={styles.track} />
          {/* Until the width is known, there is no place for them. */}
          {width > THUMB && (
            <>
              <View style={[styles.reached, { width: THUMB / 2 + share * (width - THUMB) }]} />
              <View
                testID={`${testID}-thumb`}
                style={[styles.thumb, { left: share * (width - THUMB) }]}
              />
            </>
          )}
        </View>
      </GestureDetector>
      {/* The label of the slider says what the numbers go to. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.ends}
      >
        <Text style={styles.end}>{ends[0]}</Text>
        <Text style={[styles.end, styles.last]}>{ends[1]}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  slider: {
    height: sizes.touchTarget,
    justifyContent: 'center',
  },
  track: {
    height: TRACK,
    borderRadius: radii.pill,
    backgroundColor: colors.separator,
  },
  reached: {
    position: 'absolute',
    height: TRACK,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  end: {
    ...typography.paragraphSmall,
    flexShrink: 1,
    color: colors.textSecondary,
  },
  last: {
    textAlign: 'right',
  },
}));
