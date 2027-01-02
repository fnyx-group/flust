import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { watchFilterStatus } from '@/features/filter/filter-changes';
import { RequestCountdown } from '@/features/filter/request-countdown';
import { RequestFooter } from '@/features/filter/request-footer';
import { useAnnounceChange } from '@/features/filter/use-announce-change';
import { useLastFailure } from '@/features/filter/use-last-failure';
import { useStoredRequest } from '@/features/filter/use-stored-request';
import type { KeptApps } from '@/features/kept-apps/kept-apps';
import {
  enablingText,
  keptAppsNotice,
  shownTurningOff,
  spokenKeptAppsRequest,
  turningOffText,
  type KeptAppsAction,
} from '@/features/kept-apps/labels';
import { useKeptApps, useKeptAppsView } from '@/features/kept-apps/use-kept-apps';
import { useLock } from '@/features/lock/lock-context';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { SwitchRow } from '@/ui/switch-row';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type KeptAppsRowProps = {
  // The filter asks for the access to Screen Time, or is about to: one dialog at a time.
  filterAsking: boolean;
  // The filter was turned off without the access, and can come back with it.
  filterMayReturn: boolean;
};

// The switch that keeps apps from being deleted on an iPhone, under the one of the filter
// (docs/decisions/0077-keep-apps-on-iphone.md). All that it has to say is under it, its wait and its
// buttons included, so that it is never taken for the filter's, which has the top and the bottom of
// the screen.
export function KeptAppsRow(props: KeptAppsRowProps) {
  const kept = useKeptApps();
  return kept === null ? null : <Row kept={kept} {...props} />;
}

function Row({ kept, filterAsking, filterMayReturn }: KeptAppsRowProps & { kept: KeptApps }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const lock = useLock();
  const { setting, enabling, turningOff, requests } = kept;
  const { view, refresh } = useKeptAppsView(kept);
  const { request, phase, ...stored } = useStoredRequest(requests);
  const progress = useSyncExternalStore(watchFilterStatus, setting.progress);
  const asking = progress !== 'idle';
  const awaitingAnswer = progress === 'waiting';
  const [retries, setRetries] = useState(0);

  useFocusEffect(useCallback(() => kept.shownInFront(), [kept]));

  // What shows here may be from before the screen was covered: it only says when to look.
  const over = request !== null && (view.state === 'off' || view.state === 'unconfirmed-off');
  useEffect(() => {
    if (over) requests.dropIfOver();
  }, [over, requests]);

  const problem = useLastFailure(
    enabling,
    (last) => (asking || view.state === 'on' ? null : last),
    (shown) => enablingText(t, shown),
  );
  // Only once the request is known: one that expired since takes its failure with it.
  const failure = useLastFailure(
    turningOff,
    (last) => (stored.loaded && !asking ? shownTurningOff(last, view) : null),
    (shown) => turningOffText(t, shown),
  );
  const notice = keptAppsNotice(t, view);
  const statusLine = notice?.texts.join(' ') ?? t(`keptApps.status.${view.state}`);
  // The end of each "Try again" is worth hearing, even when it is the same.
  useAnnounceChange(view.state === 'checking' ? null : `${statusLine} ${retries}`, statusLine, {
    afterWait: notice !== null,
  });
  useAnnounceChange(
    awaitingAnswer ? 'asked' : 'none',
    awaitingAnswer ? t('filter.screenTime.asked') : '',
  );
  useAnnounceChange(
    stored.loaded ? (phase?.phase ?? 'none') : null,
    phase === null ? '' : spokenKeptAppsRequest(t, phase),
  );

  // A second tap in the same frame does nothing, and leaves what the first one will have to say.
  async function turnOn() {
    if (setting.progress() !== 'idle') return;
    const turn = enabling.begin();
    turningOff.begin();
    const outcome = await setting.turnOn((task) => lock.withSystemScreen(task));
    refresh();
    // The state already says that it is not known.
    if (outcome === 'started' || outcome === 'canceled' || outcome === 'unknown') return;
    enabling.end(turn, outcome);
  }

  // For what the person has already waited for and confirmed. It never turns anything on.
  async function finish() {
    if (setting.progress() !== 'idle') return;
    setRetries((count) => count + 1);
    const turn = enabling.begin();
    const found = await setting.finishTurningOff((task) => lock.withSystemScreen(task));
    refresh();
    if (found !== null) enabling.end(turn, found);
  }

  function checkAgain() {
    setRetries((count) => count + 1);
    setting.checkAgain();
  }

  // These two take back a wish that waits for Apple's dialog, which may never be answered, as for the
  // blocked apps: nothing may hold the way out.
  function openConfirm() {
    setting.withdraw();
    stored.openConfirm();
  }

  function turnOff() {
    setting.withdraw();
    // Confirmed already: only the iPhone has not followed.
    if (stuck) checkAgain();
    else void requests.askToTurnOff();
  }

  async function confirm() {
    stored.closeConfirm();
    await requests.confirm();
    refresh();
  }

  const act: Record<KeptAppsAction, () => void> = {
    turnOn: () => void turnOn(),
    finish: () => void finish(),
    check: checkAgain,
  };
  const stuck = view.state === 'off' && view.stuck === true;
  const on =
    stuck || view.state === 'on' || view.state === 'inactive' || view.state === 'unconfirmed';
  // Neither on nor off until Screen Time has answered: nothing to switch.
  const answers = view.state !== 'checking' && view.state !== 'unknown';
  const working = asking || stored.busy;
  // A wish that only waits for Apple's dialog can still be taken back.
  const tooLate = progress === 'working' || stored.busy;
  // Said before anything here asks for the access, as the filter does of itself.
  const warns = filterMayReturn && view.state !== 'on' && !stuck;
  const silent =
    notice === null &&
    !warns &&
    phase === null &&
    problem === null &&
    failure === null &&
    !awaitingAnswer;
  return (
    <>
      <SwitchRow
        title={t('keptApps.title')}
        subtitle={t('keptApps.hint')}
        value={on}
        disabled={request !== null || !answers || (on ? tooLate : working || filterAsking)}
        onChange={(next) => (next ? void turnOn() : turnOff())}
      >
        {!silent && (
          <View style={styles.under}>
            {notice?.texts.map((text) => (
              <Text key={text} style={styles.note}>
                {text}
              </Text>
            ))}
            {warns && <Text style={styles.note}>{t('keptApps.filterMayReturn')}</Text>}
            {notice !== null && notice.action !== null && (
              <Button
                variant="secondary"
                label={notice.action.label}
                // The others open nothing over the dialog of the filter: one reads, and the other
                // waits for the same answer.
                disabled={working || (notice.action.kind === 'turnOn' && filterAsking)}
                onPress={act[notice.action.kind]}
              />
            )}
            {phase !== null && (
              <>
                <Text style={styles.note}>
                  {t(
                    phase.phase === 'confirm'
                      ? 'filter.request.unanswered'
                      : 'keptApps.request.about',
                  )}
                </Text>
                <RequestCountdown pending={phase} />
              </>
            )}
            {problem !== null && (
              <Text accessibilityRole="alert" style={styles.notice}>
                {enablingText(t, problem)}
              </Text>
            )}
            {failure !== null && (
              <Text accessibilityRole="alert" style={styles.notice}>
                {turningOffText(t, failure)}
              </Text>
            )}
            {phase !== null && (
              <RequestFooter
                phase={phase.phase}
                working={tooLate}
                busy={stored.busy}
                about={t('keptApps.title')}
                onConfirm={openConfirm}
                onCancel={requests.cancel}
              />
            )}
            {awaitingAnswer && <Text style={styles.notice}>{t('filter.screenTime.asked')}</Text>}
          </View>
        )}
      </SwitchRow>
      <ConfirmSheet
        visible={stored.confirming}
        title={t('keptApps.request.confirmTitle')}
        confirmLabel={t('filter.request.confirm')}
        cancelLabel={t('filter.request.keep')}
        onConfirm={() => void confirm()}
        onCancel={stored.closeConfirm}
      />
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  under: {
    gap: spacing.l,
    paddingBottom: spacing.l,
  },
  note: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  notice: {
    ...typography.body,
    color: colors.text,
  },
}));
