import { useEffect, type ReactNode } from 'react';
import { Text } from 'react-native';

import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type NoticePlaces = { inContent: ReactNode; inFooter: ReactNode };

// How something ended, over the buttons that try again. With large text, a few sentences there would
// push the buttons out of a small screen: the notice then ends the content, and `holdEnd` keeps the
// end of the scroll in view. It must stay the same from one render to the next. Android reads the
// notice through its live region.
export function useNotice(notice: string | null, holdEnd: (hold: boolean) => void): NoticePlaces {
  const styles = useStyles();
  const large = useLargeText();

  useEffect(() => {
    holdEnd(large && notice !== null);
  }, [large, notice, holdEnd]);

  if (notice === null) return { inContent: null, inFooter: null };
  const line = (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.notice, !large && styles.inFooter]}
    >
      {notice}
    </Text>
  );
  return large ? { inContent: line, inFooter: null } : { inContent: null, inFooter: line };
}

const useStyles = makeStyles(({ colors }) => ({
  notice: {
    ...typography.body,
    color: colors.text,
  },
  inFooter: {
    marginBottom: spacing.s,
    textAlign: 'center',
  },
}));
