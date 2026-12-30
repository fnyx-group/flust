import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  isSolved,
  joinedTiles,
  newPuzzle,
  PUZZLE_SIZES,
  turnTile,
  type Puzzle as PuzzleState,
} from '@/domain/wave-puzzle';
import { ExerciseFrame } from '@/features/exercises/exercise-frame';
import {
  exerciseName,
  spokenPuzzle,
  spokenRule,
  tileLabel,
  tileState,
} from '@/features/exercises/labels';
import { LitLines } from '@/features/exercises/lit-lines';
import { useFollowing } from '@/features/exercises/use-following';
import { announce } from '@/features/filter/use-announce-change';
import { useMotion } from '@/features/shared/use-motion';
import { Button } from '@/ui/button';
import { durations } from '@/ui/motion';
import { Pressable } from '@/ui/pressable';
import { StillLines } from '@/ui/still-lines';
import { sizes, spacing } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';
import { BENT_LINES, sideLines, STRAIGHT_LINES, TILE_BOX } from '@/ui/tile-lines';

const MOST_TILE = 74;
const MOST_WIDTH = 350;
// A tile is a button.
const LEAST_TILE = sizes.touchTarget;

const TURN_MS = 260;

// Once all is joined, a light runs along the wave: each tile shines this long, a little after the one
// before.
const SHINE_MS = 1_100;
const NEXT_TILE_MS = 55;
// The part of that time in which it lights up.
const SHINE_AT = 0.25;

const isLast = (level: number) => level === PUZZLE_SIZES.length - 1;

// "Relie l'onde". Nothing is counted and nothing is kept: leaving it loses the puzzle, and the next
// one is as good.
export function Puzzle() {
  const { t } = useTranslation();
  const [level, setLevel] = useState(0);
  const [puzzle, setPuzzle] = useState(() => newPuzzle(PUZZLE_SIZES[0], Math.random));
  // One for each puzzle, so that nothing turns from the tiles of the last one.
  const [round, setRound] = useState(0);
  const [room, setRoom] = useState(0);
  const moves = useMotion() === 'moving';
  const solved = isSolved(puzzle);
  // Two taps can come before the first one is drawn: the second one turns what the first has left.
  const latest = useRef(puzzle);
  const shown = useFollowing(solved ? 1 : 0, durations.fade, moves);

  function turn(index: number) {
    if (isSolved(latest.current)) return;
    const after = turnTile(latest.current, index);
    latest.current = after;
    setPuzzle(after);
    announce(
      isSolved(after) ? t('emergency.exercises.puzzle.solved') : tileState(t, after, index),
      true,
    );
  }

  function another() {
    if (!isSolved(latest.current)) return;
    const next = isLast(level) ? level : level + 1;
    const after = newPuzzle(PUZZLE_SIZES[next] ?? PUZZLE_SIZES[0], Math.random);
    latest.current = after;
    setLevel(next);
    setPuzzle(after);
    setRound(round + 1);
    // The button that was pressed goes away, and nothing else says what has come.
    announce(spokenPuzzle(t, after), true);
  }

  return (
    <ExerciseFrame
      title={exerciseName(t, 'puzzle')}
      place={round}
      rule={t(`emergency.exercises.puzzle.${solved ? 'solved' : 'rule'}`)}
      spokenRule={solved ? undefined : spokenRule(t, puzzle)}
    >
      <View
        testID="puzzle-room"
        onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
        style={[styles.room, { minHeight: puzzle.rows * LEAST_TILE }]}
      >
        {room > 0 && (
          <Table
            key={round}
            puzzle={puzzle}
            room={room}
            solved={solved}
            moves={moves}
            onTurn={turn}
          />
        )}
      </View>
      {/* It keeps its room while it is hidden, so that the puzzle never moves. */}
      <Animated.View
        accessibilityElementsHidden={!solved}
        importantForAccessibility={solved ? 'auto' : 'no-hide-descendants'}
        pointerEvents={solved ? 'auto' : 'none'}
        style={[styles.another, { opacity: shown }]}
      >
        <Button
          variant="pill"
          label={t('emergency.exercises.puzzle.another')}
          disabled={!solved}
          onPress={another}
        />
      </Animated.View>
    </ExerciseFrame>
  );
}

type TableProps = {
  puzzle: PuzzleState;
  room: number;
  solved: boolean;
  moves: boolean;
  onTurn: (index: number) => void;
};

function Table({ puzzle, room, solved, moves, onTurn }: TableProps) {
  const { width } = useWindowDimensions();
  const { columns, rows, tiles, entry, exit } = puzzle;
  const across = Math.min(MOST_WIDTH, width - 2 * spacing.screen) / columns;
  const size = Math.floor(Math.max(LEAST_TILE, Math.min(MOST_TILE, across, room / rows)));
  const joined = joinedTiles(puzzle);
  const shine = useShine(solved && moves, tiles.length);
  // Up to the edge of the screen.
  const side = Math.ceil((width - size * columns) / 2);
  const lines = sideLines((side * TILE_BOX) / size);
  const topOf = (index: number) => Math.floor(index / columns) * size;
  return (
    <View style={styles.middle}>
      <View style={{ width: size * columns }}>
        <View pointerEvents="none" style={[styles.side, { top: topOf(entry), left: -side }]}>
          <LitLines path={lines} lit moves={moves} width={side} height={size} />
        </View>
        <View pointerEvents="none" style={[styles.side, { top: topOf(exit), right: -side }]}>
          <LitLines path={lines} lit={solved} moves={moves} width={side} height={size} />
        </View>
        <View style={styles.tiles}>
          {tiles.map((_, index) => (
            <TileButton
              key={index}
              puzzle={puzzle}
              index={index}
              size={size}
              lit={joined.includes(index)}
              shine={solved && moves ? shineOf(shine, joined.indexOf(index), tiles.length) : null}
              solved={solved}
              moves={moves}
              onTurn={onTurn}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const shineTime = (tiles: number) => SHINE_MS + NEXT_TILE_MS * (tiles - 1);

// From 0 to 1, once, at a constant speed: each tile takes its part of it.
function useShine(on: boolean, tiles: number): Animated.Value {
  const [shine] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) return;
    const run = Animated.timing(shine, {
      toValue: 1,
      duration: shineTime(tiles),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [on, shine, tiles]);
  return shine;
}

function shineOf(shine: Animated.Value, order: number, tiles: number) {
  const at = (ms: number) => (order * NEXT_TILE_MS + ms) / shineTime(tiles);
  return shine.interpolate({
    inputRange: [at(0), at(SHINE_MS * SHINE_AT), at(SHINE_MS)],
    outputRange: [0, 1, 0],
    extrapolate: 'clamp',
  });
}

type TileButtonProps = {
  puzzle: PuzzleState;
  index: number;
  size: number;
  lit: boolean;
  shine: Animated.AnimatedInterpolation<number> | null;
  solved: boolean;
  moves: boolean;
  onTurn: (index: number) => void;
};

function TileButton({ puzzle, index, size, lit, shine, solved, moves, onTurn }: TileButtonProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const tile = puzzle.tiles[index];
  const turned = useFollowing(tile?.turns ?? 0, TURN_MS, moves);
  const path = tile?.shape === 'bend' ? BENT_LINES : STRAIGHT_LINES;
  const rotate = turned.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tileLabel(t, puzzle, index)}
      accessibilityHint={solved ? undefined : t('emergency.exercises.puzzle.tileHint')}
      disabled={solved}
      onPress={() => onTurn(index)}
      style={{ width: size, height: size }}
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <LitLines path={path} lit={lit} moves={moves} height={size} />
        {shine !== null && (
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: shine }]}>
            <StillLines path={path} color={colors.text} height={size} lineWidth={2} />
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The height that the texts and the buttons leave.
  room: {
    flexGrow: 1,
    marginVertical: spacing.m,
  },
  // Out of the flow, so that the room does not depend on what is drawn in it.
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  side: {
    position: 'absolute',
  },
  another: {
    alignItems: 'center',
  },
});
