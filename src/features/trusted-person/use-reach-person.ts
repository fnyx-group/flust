import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Linking, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { personCallUrl, personMessageUrl, type TrustedPerson } from '@/domain/trusted-person';
import { openHelp } from '@/features/help/open-help';
import { useLock } from '@/features/lock/lock-context';
import { defaultMessage } from '@/features/trusted-person/default-message';

// A message or a call to the trusted person, in one tap. The phone's own apps open with the number,
// and the text for a message: flust sends nothing, calls nobody, and records neither. `failure` is
// what to show under the button when nothing opened. It holds the number of the person, so the
// component that calls this has that number as its key: another person starts without it.
export function useReachPerson({ number, message }: TrustedPerson) {
  const { t } = useTranslation();
  const { locked } = useLock();
  const [failure, setFailure] = useState<string | null>(null);
  // Read on both platforms, as the lines of the help numbers are (help-view.tsx), but after the
  // unlock for one that comes while flust is locked. Queued, since the focus moves as the lock screen
  // goes.
  const heard = useRef<string | null>(null);
  useEffect(() => {
    if (failure === null) heard.current = null;
    if (failure === null || locked || heard.current === failure) return;
    heard.current = failure;
    AccessibilityInfo.announceForAccessibilityWithOptions(failure, { queue: true });
  }, [failure, locked]);

  async function open(url: string, failed: string) {
    setFailure(null);
    if ((await openHelp((target) => Linking.openURL(target), url)) === 'opened') return;
    setFailure(failed);
  }

  return {
    failure,
    write: () => {
      const platform = Platform.OS === 'ios' ? 'ios' : 'android';
      const url = personMessageUrl(number, message ?? defaultMessage(t), platform);
      void open(url, t('trustedPerson.writeFailed', { number: number.written }));
    },
    call: () => {
      const failed = t('trustedPerson.callFailed', { number: number.written });
      void open(personCallUrl(number), failed);
    },
  };
}
