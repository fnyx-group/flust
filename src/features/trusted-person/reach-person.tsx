import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Linking, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { personCallUrl, personMessageUrl, type TrustedPerson } from '@/domain/trusted-person';
import { HelpFailure, OtherActionRow, PersonActionRow } from '@/features/help/help-row';
import { openHelp } from '@/features/help/open-help';
import { useLock } from '@/features/lock/lock-context';
import { defaultMessage } from '@/features/trusted-person/default-message';
import { RowGroup } from '@/ui/row-group';
import { SectionLabel } from '@/ui/section-label';
import { spacing } from '@/ui/theme';

// A message or a call to the trusted person, in one tap. The phone's own apps open with the number,
// and the text for a message: flust sends nothing, calls nobody, and records neither.
export function ReachPerson({ person: { name, number, message } }: { person: TrustedPerson }) {
  const { t } = useTranslation();
  const { locked } = useLock();
  const [failure, setFailure] = useState<string | null>(null);
  // Read on both platforms, as the lines of the help numbers are (help-view.tsx), but after the
  // unlock for one that comes while flust is locked: it holds the number of the person. Queued, since the focus moves as the lock screen goes.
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

  function write() {
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    const url = personMessageUrl(number, message ?? defaultMessage(t), platform);
    void open(url, t('trustedPerson.writeFailed', { number: number.written }));
  }

  function call() {
    const failed = t('trustedPerson.callFailed', { number: number.written });
    void open(personCallUrl(number), failed);
  }

  return (
    <View style={styles.section}>
      <SectionLabel>{t('trustedPerson.title')}</SectionLabel>
      <RowGroup>
        <View>
          <PersonActionRow
            name={t('trustedPerson.write', { name })}
            detail={t('trustedPerson.writeDetail')}
            action="text"
            accessibilityHint={t('trustedPerson.writeHint')}
            onPress={write}
          />
          <OtherActionRow
            label={t('trustedPerson.call', { name })}
            accessibilityLabel={t('trustedPerson.callSpoken', { name })}
            accessibilityHint={t('trustedPerson.callHint')}
            onPress={call}
          />
          {failure !== null && <HelpFailure message={failure} />}
        </View>
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.m,
  },
});
