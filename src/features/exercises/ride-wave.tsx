import { useState } from 'react';
import { useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { waveRise } from '@/domain/urge-rating';
import { useRide, type RideLife } from '@/features/exercises/use-ride';
import { useMotion, type Motion } from '@/features/shared/use-motion';
import { BALL, ridePaths } from '@/ui/ride-veils';
import { radii, spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { WaveDrawing } from '@/ui/wave-drawing';
import { ridingWave } from '@/ui/wave-motion';
import { WAVE_WIDTH } from '@/ui/wave-path';

const MOST_HEIGHT = 270;
const LEAST_HEIGHT = 120;

type RideWaveProps = {
  // How strong the urge was said to be: the wave is as high.
  rating: number;
  // Whether the ball is on it, for a finger to steer.
  ridden: boolean;
  life: RideLife;
  // Whether a finger is on it, each time that changes.
  onHold: (held: boolean) => void;
  // What it is, for a screen reader, when there is something to do with it.
  label: string;
};

// From one edge of the screen to the other, in the height that the rest leaves.
export function RideWave({ rating, ridden, life, onHold, label }: RideWaveProps) {
  const styles = useStyles();
  const [room, setRoom] = useState(0);
  const motion = useMotion();
  const height = Math.min(MOST_HEIGHT, Math.floor(room));
  return (
    <View
      testID="ride"
      accessible={ridden}
      accessibilityRole="image"
      accessibilityLabel={label}
      accessibilityElementsHidden={!ridden}
      importantForAccessibility={ridden ? 'yes' : 'no-hide-descendants'}
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
      style={styles.room}
    >
      {/* Until it is known whether it may move: either picture would jump to the other. */}
      {height > 0 && motion !== 'unknown' && (
        <Ride
          motion={motion}
          height={height}
          rating={rating}
          ridden={ridden}
          life={life}
          onHold={onHold}
        />
      )}
    </View>
  );
}

type RideProps = Omit<RideWaveProps, 'label'> & { motion: Motion; height: number };

function Ride({ motion, height, rating, ridden, life, onHold }: RideProps) {
  const styles = useStyles();
  // Never 0, which it can be for a moment: the drawing divides by it.
  const width = Math.max(1, useWindowDimensions().width);
  const point = width / WAVE_WIDTH;
  const { ride, sheet, steer } = useRide(motion, {
    rise: waveRise(rating),
    width,
    height,
    life,
  });

  const paths = useDerivedValue(() => {
    const { moved, rise } = ride.get();
    return ridePaths(sheet, ridingWave(moved, rise));
  });
  const place = useAnimatedStyle(() => {
    const { x, y } = ride.get();
    return {
      transform: [
        { translateX: x * point - BALL / 2 },
        { translateY: height / 2 + y * point - BALL / 2 },
      ],
    };
  });

  // It only listens to the touches, never answers them: the screen still scrolls from here.
  const follow = ({ nativeEvent }: GestureResponderEvent) => steer(nativeEvent.locationX / point);
  const hold = (event: GestureResponderEvent) => {
    follow(event);
    onHold(true);
  };
  const leave = () => {
    steer(null);
    onHold(false);
  };
  return (
    <View
      testID="ride-touch"
      pointerEvents={ridden ? 'box-only' : 'none'}
      onTouchStart={hold}
      onTouchMove={follow}
      onTouchEnd={leave}
      onTouchCancel={leave}
      style={styles.sea}
    >
      <WaveDrawing paths={paths} width={width} height={height} />
      {ridden && <Animated.View testID="ball" style={[styles.ball, place]} />}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  room: {
    flexGrow: 1,
    minHeight: LEAST_HEIGHT,
    maxHeight: MOST_HEIGHT,
    marginHorizontal: -spacing.screen,
    marginVertical: 'auto',
  },
  // Out of the flow, so that the room does not depend on what is drawn in it.
  sea: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  ball: {
    position: 'absolute',
    width: BALL,
    height: BALL,
    borderRadius: radii.pill,
    backgroundColor: colors.text,
  },
}));
