import { useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { undoOffer, type LapseRecord, type UndoOffer } from '@/domain/lapse';
import { utcToLocal } from '@/domain/local-time';
import { useClock } from '@/features/clock/clock-context';
import { undoLapse } from '@/features/lapse/undo-lapse';
import { useSession } from '@/features/session/session-context';
import { deviceCalendar, deviceOffsetAt } from '@/features/shared/device-time';
import { formatDateTime } from '@/features/shared/time-picker/format';
import { useStorage } from '@/features/storage/storage-context';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { controlOpacity } from '@/ui/control-opacity';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { Pressable } from '@/ui/pressable';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type LapseLineProps = {
  journey: Journey;
  latestLapse: LapseRecord | null;
  // The line's height, and 0 while it does not show.
  onHeight: (height: number) => void;
};

// One line under the wave, "It's good that you logged it." and the undo button, until local midnight
// and at least an hour after the lapse was logged. Plain text: no color, no record, no animation. A
// lapse later than the phone's time keeps it longer: it then gives its date, and the undo asks first,
// since it may be an old one seen with the clock behind.
export function LapseLine({ journey, latestLapse, onHeight }: LapseLineProps) {
  const offer = useClock((now) => undoOffer(latestLapse, now, deviceOffsetAt));
  const shown = offer !== null && latestLapse !== null;
  // As it goes away, what is around it moves, or the undo of the lapse before takes its place.
  useIgnoreLateTaps(shown && String(latestLapse.id));
  // Before the next drawing, so that the wave takes the room of the line at once.
  useLayoutEffect(() => {
    if (!shown) onHeight(0);
  }, [shown, onHeight]);
  if (offer === null || latestLapse === null) return null;
  // A new lapse gets a fresh line, so an error about the previous one never stays on screen.
  return (
    <Undo
      key={latestLapse.id}
      journey={journey}
      record={latestLapse}
      offer={offer}
      onHeight={onHeight}
    />
  );
}

type UndoProps = {
  journey: Journey;
  record: LapseRecord;
  offer: UndoOffer;
  onHeight: (height: number) => void;
};

function Undo({ journey, record, offer, onHeight }: UndoProps) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const storage = useStorage();
  const { setLapses } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [{ hour12 }] = useState(deviceCalendar);
  const date = formatDateTime(i18n.language, utcToLocal(record.at, deviceOffsetAt), hour12);
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const undoing = useRef(false);

  async function undo() {
    if (undoing.current) return;
    undoing.current = true;
    setBusy(true);
    setFailed(false);
    const result = await undoLapse(storage.lapses, journey, record);
    undoing.current = false;
    setBusy(false);
    if (result.ok) {
      setLapses(result.value.journey, result.value.latestLapse);
      return;
    }
    setFailed(true);
    if (Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility(t('home.lapse.undoFailed'));
  }

  return (
    <View style={styles.undo} onLayout={(event) => onHeight(event.nativeEvent.layout.height)}>
      <View style={styles.undoRow}>
        <Text style={styles.text}>
          {offer === 'just-logged' ? t('home.lapse.support') : t('home.lapse.dated', { date })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.lapse.undoSpoken')}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          hitSlop={spacing.s}
          onPress={() => (offer === 'just-logged' ? void undo() : setConfirming(true))}
          style={({ pressed }) => [styles.undoButton, controlOpacity(pressed, busy)]}
        >
          <Text style={styles.undoLabel}>{t('home.lapse.undo')}</Text>
        </Pressable>
      </View>
      {failed && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.text, styles.failed]}
        >
          {t('home.lapse.undoFailed')}
        </Text>
      )}
      <ConfirmSheet
        visible={confirming}
        title={t('home.lapse.confirm.title')}
        message={t('home.lapse.confirm.message', { date })}
        cancelLabel={t('home.lapse.confirm.keep')}
        confirmLabel={t('home.lapse.undo')}
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void undo();
        }}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  undo: {
    alignItems: 'center',
  },
  undoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.s,
  },
  text: {
    ...typography.body,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  // Over the line of the first row.
  failed: {
    paddingBottom: spacing.s,
  },
  undoButton: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
  },
  undoLabel: {
    ...typography.textButton,
    color: colors.text,
    textDecorationLine: 'underline',
  },
}));
