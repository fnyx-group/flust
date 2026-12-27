import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { eraseFilter } from '@/data/native';
import { succeedsInTime } from '@/lib/erase-steps';
import { Button } from '@/ui/button';
import { HintCard } from '@/ui/hint-card';
import { IconFlower } from '@/ui/icon-flower';
import { FilterLeftIcon, NextIcon, SystemSettingsIcon } from '@/ui/icons';
import { MessageScreen, MessageText } from '@/ui/message-screen';
import { PaleGround } from '@/ui/theme-context';

// After an erase that took everything but the iPhone filter, which lives in Apple's store
// (docs/decisions/0057-ios-content-filter.md). Nothing is left to protect, so it locks nobody out:
// "Continue" opens flust as new. Trying again belongs to the erase just asked for, so it needs no
// wait, and only this screen offers it: once flust is open, turning off a filter still there takes
// the 20 minutes. The store did not say that it is empty, so the filter may be on or not. Storage
// is still closed here, so flust has not taken the filter for one the person wants.
export function FilterLeftScreen({ onContinue }: { onContinue: () => void }) {
  return (
    <PaleGround>
      <FilterLeft onContinue={onContinue} />
    </PaleGround>
  );
}

function FilterLeft({ onContinue }: { onContinue: () => void }) {
  const { t } = useTranslation();
  const [trying, setTrying] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function tryAgain() {
    if (running.current) return;
    running.current = true;
    setTrying(true);
    setFailed(false);
    const cleared = await succeedsInTime(eraseFilter);
    running.current = false;
    if (!mounted.current) return;
    if (cleared) {
      onContinue();
      return;
    }
    setTrying(false);
    setFailed(true);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t('erase.filterLeft.failed'));
    }
  }

  return (
    <MessageScreen
      drawing={(size) => <IconFlower petals={7} icon={FilterLeftIcon} size={size} />}
      title={t('erase.filterLeft.title')}
      paragraphs={[t('erase.filterLeft.body')]}
      notice={failed ? t('erase.filterLeft.failed') : null}
      actions={
        <>
          <Button
            icon={NextIcon}
            label={t('erase.filterLeft.retry')}
            disabled={trying}
            onPress={() => void tryAgain()}
          />
          <Button
            variant="plain"
            label={t('erase.filterLeft.continue')}
            disabled={trying}
            onPress={onContinue}
          />
        </>
      }
    >
      <HintCard tone="calm" icon={SystemSettingsIcon}>
        {t('erase.filterLeft.settings')}
      </HintCard>
      <MessageText>{t('erase.filterLeft.later')}</MessageText>
    </MessageScreen>
  );
}
