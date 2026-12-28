import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { inSupportWindow, undoOffer, type LapseRecord, type UndoOffer } from '@/domain/lapse';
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
import { fonts, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// One short line under the wave during the hours after a lapse, read without scrolling. Plain text: no
// color, no record, no animation.
export function SupportLine({ latestLapse }: { latestLapse: LapseRecord | null }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const supports = useClock((now) => inSupportWindow(latestLapse, now));
  if (!supports) return null;
  return <Text style={styles.support}>{t('home.lapse.support')}</Text>;
}

type UndoLineProps = {
  journey: Journey;
  latestLapse: LapseRecord | null;
  // The line's height, and 0 once it hides. Moving the line elsewhere reports nothing in between,
  // so the home screen never sees it gone while it only moves.
  onHeight: (height: number) => void;
};

// "Lapse noted." and the undo button, until local midnight and at least an hour after the lapse
// was logged. A lapse later than the phone's time keeps them longer: the line then gives its date, and
// the undo asks first, since it may be an old one seen with the clock behind.
export function UndoLine({ journey, latestLapse, onHeight }: UndoLineProps) {
  const offer = useClock((now) => undoOffer(latestLapse, now, deviceOffsetAt));
  const shown = offer !== null && latestLapse !== null;
  // The link that logs a lapse takes its place as it goes away, or the undo of the lapse before.
  useIgnoreLateTaps(shown && String(latestLapse.id));
  useEffect(() => {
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
        <Text style={styles.noted}>
          {offer === 'just-logged' ? t('home.lapse.noted') : t('home.lapse.dated', { date })}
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
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.noted}>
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
  support: {
    ...typography.paragraph,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  undo: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  undoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
  },
  noted: {
    ...typography.caption,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  undoButton: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
  },
  undoLabel: {
    ...typography.caption,
    fontFamily: fonts.medium,
    color: colors.text,
    textDecorationLine: 'underline',
  },
}));
