import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';

type ExerciseFrameProps = {
  title: string;
  // What a screen reader says of it, when it needs more than its words.
  spokenTitle?: string;
  // Over the title, a part of it.
  over?: ReactNode;
  // The title is read as it comes, except when it only comes back.
  quiet?: boolean;
  // The titles that take each other's place by themselves. While one of them shows, there is room for
  // the highest one, so that nothing under them moves.
  titles?: readonly string[];
  // What is shown: a step, a puzzle. Another one starts from its top.
  place?: string | number;
  rule?: string;
  spokenRule?: string;
  children: ReactNode;
};

// What the exercises share: a title and a line in the middle, over what they hold.
export function ExerciseFrame({
  title,
  spokenTitle,
  over,
  quiet = false,
  titles,
  place,
  rule,
  spokenRule,
  children,
}: ExerciseFrameProps) {
  const styles = useStyles();
  const scroll = useRef<ScrollViewInstance>(null);
  const shown = useRef(place);
  useEffect(() => {
    if (shown.current === place) return;
    shown.current = place;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [place]);
  return (
    <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.head}>
        {over}
        <TitleRoom title={title} titles={titles}>
          <Title type="heading" centered spoken={spokenTitle} announced={!quiet}>
            {title}
          </Title>
        </TitleRoom>
      </View>
      {rule !== undefined && (
        <Text accessibilityLabel={spokenRule} style={styles.rule}>
          {rule}
        </Text>
      )}
      {children}
    </ScrollView>
  );
}

type TitleRoomProps = {
  title: string;
  titles: readonly string[] | undefined;
  children: ReactNode;
};

// As high as the highest of `titles`, whatever the size of the text and the width of the screen: each
// one is laid out under the title, unseen, and measured before the first of them shows.
function TitleRoom({ title: shown, titles = [], children }: TitleRoomProps) {
  const styles = useStyles();
  const [heights, setHeights] = useState<Readonly<Record<string, number>>>({});
  const highest = titles.includes(shown)
    ? Math.max(...titles.map((title) => heights[title] ?? 0))
    : 0;
  return (
    <View style={[styles.room, { minHeight: highest }]}>
      {titles.length > 0 && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={styles.measured}
        >
          {titles.map((title) => (
            <View
              key={title}
              testID="title-room"
              onLayout={({ nativeEvent: { layout } }) =>
                setHeights((now) => ({ ...now, [title]: layout.height }))
              }
              style={styles.unseen}
            >
              <Title type="heading" centered announced={false}>
                {title}
              </Title>
            </View>
          ))}
        </View>
      )}
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // Over the padding of the screen, which would cut the lines that go to its edges.
  scroll: {
    flex: 1,
    marginHorizontal: -spacing.screen,
  },
  // At least as high as the screen, for what takes the room left.
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.m,
  },
  head: {
    marginTop: spacing.xs,
  },
  room: {
    justifyContent: 'center',
  },
  measured: {
    ...StyleSheet.absoluteFill,
    opacity: 0,
  },
  // One over the other, each as high as its text.
  unseen: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  rule: {
    ...typography.paragraph,
    marginTop: spacing.s,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
