import { Text, View } from 'react-native';

import { useAnnounceChange } from '@/features/filter/use-announce-change';
import { Button } from '@/ui/button';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type RefreshNoticeProps = {
  // How many times in a row what is on screen could not be read again (use-kept-read.ts).
  failures: number;
  message: string;
  retryLabel: string;
  onRetry: () => void;
};

// Over what stays on screen when it could not be read again. It is always rendered, even when it
// shows nothing, so that it knows when it comes: it is then read aloud, as after each new try that
// fails, and a tap meant for what it moves does nothing, nor does one as it goes.
export function RefreshNotice({ failures, message, retryLabel, onRetry }: RefreshNoticeProps) {
  const styles = useStyles();
  const shown = failures > 0;
  useAnnounceChange(String(failures), shown ? message : '', { onAndroid: true });
  useIgnoreLateTaps(shown);
  if (!shown) return null;
  return (
    <View style={styles.notice}>
      <Text accessibilityRole="alert" style={styles.message}>
        {message}
      </Text>
      <Button variant="plain" label={retryLabel} onPress={onRetry} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  notice: {
    alignItems: 'center',
    paddingTop: spacing.m,
  },
  message: {
    ...typography.body,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
