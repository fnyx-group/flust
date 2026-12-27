import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { ScreenTitle } from '@/ui/screen-title';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type MessageScreenProps = {
  title: string;
  paragraphs: readonly string[];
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
  actions,
  notice = null,
  announced = false,
}: MessageScreenProps) {
  const styles = useStyles();
  return (
    <Screen bottomInset>
      <ScrollView titled contentContainerStyle={styles.content} alwaysBounceVertical={false}>
        <ScreenTitle>{title}</ScreenTitle>
        {paragraphs.map((paragraph) => (
          <Text
            key={paragraph}
            accessibilityLiveRegion={announced ? 'polite' : 'none'}
            style={styles.paragraph}
          >
            {paragraph}
          </Text>
        ))}
      </ScrollView>
      <View style={styles.actions}>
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

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.l,
  },
  paragraph: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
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
