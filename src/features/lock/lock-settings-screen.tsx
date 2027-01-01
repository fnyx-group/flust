import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LOCK_DELAYS, type LockDelay, type LockSettings } from '@/domain/lock';
import { delayLabel, lockToggleHint, lockToggleLabel } from '@/features/lock/labels';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { RadioRows } from '@/ui/radio-rows';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { SwitchRow } from '@/ui/switch-row';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLatest } from '@/ui/use-latest';

type Notice = 'stays-off' | 'stays-on' | 'same-delay' | 'save-failed' | null;

const NOTICES = {
  'stays-off': 'lock.settings.staysOff',
  'stays-on': 'lock.settings.staysOn',
  'same-delay': 'lock.settings.sameDelay',
  'save-failed': 'lock.settings.saveFailed',
} as const;

// Turning the lock on or off asks the device first, so it is known to work and cannot be turned
// off by someone else holding the unlocked phone. So does a longer delay, which protects less. A
// shorter one asks nothing.
export function LockSettingsScreen() {
  const styles = useStyles();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const [busy, setBusy] = useState(false);
  // State updates land one render later, so a second tap in the same frame still sees busy false. It
  // would then save the settings as they were before the first one.
  const working = useRef(false);
  const [notice, setNotice] = useState<Notice>(null);
  const { settings, security, paused } = lock;
  // A save can end before what it stored is drawn.
  const settingsRef = useLatest(settings);
  const noDeviceLock = security.kind === 'none';

  function show(next: Notice) {
    setNotice(next);
    if (next !== null && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t(NOTICES[next]));
    }
  }

  async function save(change: Partial<LockSettings>): Promise<void> {
    const next = { ...settingsRef.current, ...change };
    const saved = await storage.lock.saveSettings(next);
    if (!saved.ok) return show('save-failed');
    settingsRef.current = next;
    lock.applySettings(next);
  }

  function begin() {
    working.current = true;
    setBusy(true);
    show(null);
  }

  function end() {
    working.current = false;
    setBusy(false);
  }

  async function toggle(enabled: boolean) {
    if (working.current) return;
    begin();
    const owner = await askOwner();
    if (owner === 'confirmed' || (owner === 'no-device-lock' && !enabled)) {
      await save({ enabled });
    } else if (owner === 'refused') show(enabled ? 'stays-off' : 'stays-on');
    end();
  }

  async function chooseDelay(delay: LockDelay) {
    const current = settingsRef.current.delay;
    if (working.current || delay === current) return;
    begin();
    const allowed = delay < current || (await askOwner()) !== 'refused';
    if (allowed) await save({ delay });
    else show('same-delay');
    end();
  }

  // A paused lock cannot ask, and removing the screen lock already took the device passcode.
  async function askOwner(): Promise<'confirmed' | 'refused' | 'no-device-lock'> {
    const current = await lock.refreshSecurity();
    if (current.kind === 'none') return 'no-device-lock';
    const outcome = await lock.withSystemScreen(() =>
      authenticate({ prompt: t('lock.prompt'), cancel: t('lock.cancel') }),
    );
    return outcome === 'success' ? 'confirmed' : 'refused';
  }

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('lock.settings.back')}
        title={t('lock.settings.title')}
        onBack={goBack}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <RowGroup>
          <SwitchRow
            title={lockToggleLabel(t, security, Platform.OS)}
            subtitle={lockToggleHint(t, security)}
            value={settings.enabled}
            disabled={busy || (noDeviceLock && !settings.enabled)}
            onChange={(value) => void toggle(value)}
          />
        </RowGroup>
        {settings.enabled && (
          <View style={styles.section}>
            <SectionLabel>{t('lock.settings.delay')}</SectionLabel>
            <RadioRows
              accessibilityLabel={t('lock.settings.delay')}
              options={LOCK_DELAYS.map((delay) => ({
                key: String(delay),
                label: delayLabel(t, delay),
              }))}
              selected={String(settings.delay)}
              onSelect={(key) => void chooseDelay(Number(key))}
            />
          </View>
        )}
        {(noDeviceLock || paused || notice !== null) && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
            {notice !== null
              ? t(NOTICES[notice])
              : t(paused ? 'lock.settings.paused' : 'lock.settings.noDeviceLock')}
          </Text>
        )}
        <Text style={styles.note}>{t('lock.settings.recents')}</Text>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.l,
  },
  section: {
    gap: spacing.m,
  },
  note: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  notice: {
    ...typography.body,
    color: colors.text,
  },
}));
