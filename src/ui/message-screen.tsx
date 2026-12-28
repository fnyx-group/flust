import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { AppIcon } from '@/ui/brand/app-icon';
import { InPlace } from '@/ui/in-place';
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
  actions: ReactNode;
  // Across from the mark of flust, over the title.
  corner?: ReactNode;
  // A short line above the actions, announced when it appears.
  notice?: string | null;
  // Whether a navigation opened it: the system then moves a screen reader to it by itself, and its
  // title would be read twice.
  opened?: boolean;
  // Whether TalkBack reads the paragraphs when they show.
  announced?: boolean;
};

// The mark of flust, a title and its text, over the actions. The text scrolls when it does not fit
// above them, as with large text on a small phone. It comes in the place of a screen, so its title is
// read.
export function MessageScreen({
  title,
  paragraphs,
  children,
  actions,
  corner,
  notice = null,
  opened = false,
  announced = false,
}: MessageScreenProps) {
  const styles = useStyles();
  const large = useLargeText();
  const { more, watch } = useMoreBelow();

  return (
    <Screen bottomInset>
      <ScrollView contentContainerStyle={styles.content} alwaysBounceVertical={false} {...watch}>
        {(!large || corner !== undefined) && (
          <View style={styles.top}>
            {!large && (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <AppIcon size={MARK} />
              </View>
            )}
            {corner}
          </View>
        )}
        {opened ? (
          <ScreenTitle>{title}</ScreenTitle>
        ) : (
          <InPlace>
            <ScreenTitle>{title}</ScreenTitle>
          </InPlace>
        )}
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

const useStyles = makeStyles(({ colors }) => ({
  content: {
    flexGrow: 1,
    gap: spacing.l,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
