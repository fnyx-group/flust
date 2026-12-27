import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { mayNeverPass, type FailureScreen } from '@/features/storage/storage-failure';
import { MessageScreen } from '@/ui/message-screen';
import { Button } from '@/ui/button';
import { IconFlower } from '@/ui/icon-flower';
import { NextIcon, StorageIcon } from '@/ui/icons';

type Reason = Extract<FailureScreen, { kind: 'retry' }>['reason'];

type RetryScreenProps = {
  reason: Reason;
  onRetry: () => void;
  // Given where nothing else is within reach.
  onSafeMode?: () => void;
  // Whether the person's own retry has just failed.
  retried?: boolean;
  // Whether everything has just been erased: no data is left to open.
  erased?: boolean;
};

export function RetryScreen({
  reason,
  onRetry,
  onSafeMode,
  retried = false,
  erased = false,
}: RetryScreenProps) {
  const { t } = useTranslation();
  const message = t(messageKey(reason, retried, erased));
  // An erase that did not finish is never said to be done, even after an earlier one that was.
  const saysErased = erased && reason !== 'reset-failed';

  // The screen looks like the one just left, so what changed is read aloud. iOS has no live
  // regions, and the focus moves as the screen shows, so it is queued.
  useEffect(() => {
    if (retried && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    }
  }, [retried, message]);

  return (
    <MessageScreen
      drawing={(size) => <IconFlower petals={7} icon={StorageIcon} size={size} />}
      title={t(saysErased ? 'storage.retry.erasedTitle' : 'storage.retry.title')}
      paragraphs={[message]}
      announced={retried}
      actions={
        <>
          <Button icon={NextIcon} label={t('storage.retry.action')} onPress={onRetry} />
          {onSafeMode !== undefined && (
            <Button variant="plain" label={t('errors.safeMode.open')} onPress={onSafeMode} />
          )}
          {onSafeMode === undefined && mayNeverPass(reason) && <SafeModePlace />}
        </>
      }
    />
  );
}

// Holds the place of "Open safe mode" until a retry has failed: without it, that button would come
// where "Try again" was, under a second tap meant for it. After a failure that never offers safe
// mode, "Try again" moves up, and this place, which answers nothing, comes where it was.
function SafeModePlace() {
  const { t } = useTranslation();
  return (
    <View
      style={styles.place}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Button
        variant="plain"
        label={t('errors.safeMode.open')}
        disabled
        onPress={() => undefined}
      />
    </View>
  );
}

function messageKey(reason: Reason, retried: boolean, erased: boolean) {
  // Whoever has just erased everything is using the phone: it need not be unlocked.
  if (mayNeverPass(reason) && (retried || (erased && reason === 'key-unavailable'))) {
    return `storage.retry.restart.${reason}` as const;
  }
  // The database that could not be set up was a new one: there is no data to call intact.
  if (erased && reason === 'migration-failed') return 'storage.retry.reasons.storage-unavailable';
  return `storage.retry.reasons.${reason}` as const;
}

const styles = StyleSheet.create({
  place: {
    opacity: 0,
  },
});
