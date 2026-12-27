import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { AppIcon } from '@/ui/brand/app-icon';
import { DrawingRoom } from '@/ui/drawing-room';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { ScreenTitle } from '@/ui/screen-title';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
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
  const styles = useStyles();
  const large = useLargeText();
  const { more, watch } = useMoreBelow();

  return (
    <Screen bottomInset>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
        {...watch}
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
        <MoreBelow shown={more} />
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
  actions: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
}));
