import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { NoteSummary } from '@/domain/journal';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { EmptyJournal } from '@/features/journal/empty-journal';
import { NoteList } from '@/features/journal/note-list';
import { useKeptRead } from '@/features/navigation/use-kept-read';
import { useRouter } from '@/features/navigation/use-router';
import { deviceCalendar } from '@/features/shared/device-time';
import { RefreshNotice } from '@/features/shared/refresh-notice';
import { useStorage } from '@/features/storage/storage-context';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { PlusIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// Ticks fall on the minute; the groups only change at local midnight.
const CLOCK_ANCHOR = 0;

// A read error never leads to a reset: the notes may still be there, so it offers to try again.
// The groups follow a clock rather than the time of the last read, so they move at midnight and
// when the app comes back to the foreground on another day.
export function JournalScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const { journal } = useStorage();
  const { state, retry } = useKeptRead(useCallback(() => journal.list(), [journal]));
  const [{ firstWeekday }] = useState(deviceCalendar);
  const [clock] = useState(() => createMinuteClock(CLOCK_ANCHOR, nativeClockDeps));
  const write = () => router.push('/note');
  const open = (note: NoteSummary) =>
    router.push({ pathname: '/note', params: { id: String(note.id) } });

  return (
    <Screen>
      <View style={styles.header}>
        <ScreenTitle beside={sizes.iconButton + spacing.l}>{t('journal.title')}</ScreenTitle>
        <IconButton
          variant="main"
          accessibilityLabel={t('journal.newNote')}
          icon={PlusIcon}
          onPress={write}
        />
      </View>
      <View style={styles.body}>
        {state.status === 'failed' && (
          <View style={styles.centered}>
            <Text style={styles.message}>{t('journal.loadFailed')}</Text>
            <Button variant="secondary" label={t('journal.retry')} onPress={retry} />
          </View>
        )}
        <RefreshNotice
          failures={state.status === 'ready' ? state.refreshFailures : 0}
          message={t('journal.refreshFailed')}
          retryLabel={t('journal.retry')}
          onRetry={retry}
        />
        {state.status === 'ready' && state.value.length === 0 && <EmptyJournal onWrite={write} />}
        {state.status === 'ready' && state.value.length > 0 && (
          <ClockContext value={clock}>
            <NoteList notes={state.value} firstWeekday={firstWeekday} onOpen={open} />
          </ClockContext>
        )}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  body: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.l,
  },
  message: {
    ...typography.paragraph,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
