import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/ui/brand/app-icon';
import { DrawingRoom } from '@/ui/drawing-room';
import { ExpandIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { ScreenTitle } from '@/ui/screen-title';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type MessageScreenProps = {
  title: string;
  paragraphs: readonly string[];
  // Under the paragraphs.
  children?: ReactNode;
  // The mark of flust at the top.
  marked?: boolean;
  // Under the mark, as large as the texts leave it room, or not at all.
  drawing?: (size: number) => ReactNode;
  actions: ReactNode;
  // A short line above the actions, announced when it appears.
  notice?: string | null;
  // Whether TalkBack reads the paragraphs when they show.
  announced?: boolean;
};

// The text scrolls when it does not fit above the actions, as with large text on a small phone.
export function MessageScreen({
  title,
  paragraphs,
  children,
  drawing,
  marked = drawing !== undefined,
  actions,
  notice = null,
  announced = false,
}: MessageScreenProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const large = useLargeText();
  const room = useRef({ height: 0, content: 0, offset: 0 });
  const [more, setMore] = useState(false);

  function measure(next: Partial<typeof room.current>) {
    Object.assign(room.current, next);
    const { height, content, offset } = room.current;
    setMore(content - height - offset > HIDDEN_AT_LEAST);
  }

  return (
    <Screen bottomInset>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
        onLayout={({ nativeEvent }) => measure({ height: nativeEvent.layout.height })}
        onContentSizeChange={(_, content) => measure({ content })}
        onScroll={({ nativeEvent }) => measure({ offset: nativeEvent.contentOffset.y })}
        scrollEventThrottle={16}
      >
        {marked && !large && (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <AppIcon size={MARK} />
          </View>
        )}
        {drawing !== undefined && (
          <DrawingRoom most={DRAWING.most} least={DRAWING.least}>
            {drawing}
          </DrawingRoom>
        )}
        <ScreenTitle>{title}</ScreenTitle>
        {paragraphs.map((paragraph, index) => (
          <Text
            key={paragraph}
            accessibilityLiveRegion={announced ? 'polite' : 'none'}
            style={[styles.paragraph, index === 0 && styles.intro]}
          >
            {paragraph}
          </Text>
        ))}
        {children}
      </ScrollView>
      <View style={styles.actions}>
        {more && (
          <View
            testID="more-below"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.more}
          >
            <ExpandIcon color={colors.text} size={MORE} />
          </View>
        )}
        {notice !== null && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        )}
        {actions}
      </View>
    </Screen>
  );
}

// A paragraph among what is under them.
export function MessageText({ children }: { children: string }) {
  const styles = useStyles();
  return <Text style={styles.paragraph}>{children}</Text>;
}

// A part of a line under the edge is not worth a sign.
const HIDDEN_AT_LEAST = 8;
// Wider than the gap it is in, which its lines do not fill.
const MORE = 24;
const MARK = 34;
const DRAWING = { most: 200, least: 96 } as const;

const useStyles = makeStyles(({ colors }) => ({
  // From one edge of the screen to the other, for a wave.
  scroll: {
    marginHorizontal: -spacing.screen,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    gap: spacing.l,
  },
  paragraph: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
  // The first line belongs to the title: 8 points under it, as under the title of a back header.
  intro: {
    marginTop: spacing.s - spacing.l,
  },
  notice: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
  // A line where the text is cut, and a chevron in the gap above the buttons: over no word, and
  // without taking any room from the text.
  more: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: spacing.m,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  actions: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
}));
