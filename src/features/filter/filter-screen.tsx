import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  alwaysOnValue,
  filterView,
  isFilterWanted,
  showsAlwaysOnGear,
  showsUnusedAppsRow,
  vpnStatus,
} from '@/domain/filter-state';
import { turnYoutubeStrictOn } from '@/features/filter/filter-actions';
import { FilterDisclosureSheet } from '@/features/filter/filter-disclosure-sheet';
import { filterFailures } from '@/features/filter/filter-failures';
import { FilterMeasure } from '@/features/filter/filter-measure';
import { filterBridge, filterMeasureOn } from '@/features/filter/filter-native';
import { filterOffer } from '@/features/filter/filter-offer';
import { FilterStatusCard } from '@/features/filter/filter-status-card';
import {
  confirmTitle,
  enableProblemText,
  filterStatusLine,
  requestFailureText,
  shownFailure,
  spokenRequest,
} from '@/features/filter/labels';
import { RequestCountdown } from '@/features/filter/request-countdown';
import { useAnnounceChange } from '@/features/filter/use-announce-change';
import { useEnableFilter } from '@/features/filter/use-enable-filter';
import { useFilterRequest } from '@/features/filter/use-filter-request';
import { useFilterStatus } from '@/features/filter/use-filter-status';
import { useLastFailure } from '@/features/filter/use-last-failure';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import {
  CountdownIcon,
  FilterIcon,
  InfoIcon,
  LicensesIcon,
  SystemSettingsIcon,
  UndoIcon,
  VideoIcon,
} from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { SwitchRow } from '@/ui/switch-row';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

// Android's own settings screens, opened by intent: flust cannot change them itself. No intent
// opens the always-on setting of one app: in the VPN list, a tap on flust's name opens flust or
// offers to disconnect, and only the gear next to it leads there.
const VPN_SETTINGS = 'android.settings.VPN_SETTINGS';
const NETWORK_SETTINGS = 'android.settings.WIRELESS_SETTINGS';

// Two switches at most: anything more would be a way to weaken the filter in a weak moment
// (docs/decisions/0038-content-filter.md). The iPhone's filter has the first one only. Turning
// either on is immediate; turning either off waits 20 minutes, then asks once more
// (docs/decisions/0040-filter-delay.md).
export function FilterScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  const { status, refresh, checkAgain } = useFilterStatus({ poll: true });
  const request = useFilterRequest(refresh);
  const { pending, ask, cancel } = request;
  const enabling = useEnableFilter(status, refresh);
  const [busy, setBusy] = useState(false);
  const [retries, setRetries] = useState(0);
  const view = filterView(status);
  const vpn = vpnStatus(status);
  const enabled = isFilterWanted(view);
  const youtubeStrict = vpn === null ? false : vpn.youtubeStrict;

  // A request about something that is already off has nothing left to wait for, nor has one that
  // was applied and that flust cannot confirm: the state offers to check it.
  useEffect(() => {
    if (pending === null) return;
    const youtubeOff = vpn !== null && vpn.youtubeStrict === false;
    const off = view.state === 'off' || view.state === 'unconfirmed-off';
    if (off || (pending.kind === 'youtube' && youtubeOff)) cancel();
  }, [pending, view.state, vpn, cancel]);

  const known = view.state === 'unavailable' || view.state === 'checking' ? null : view;
  // Only once the request is known: one that expired since takes its failure with it.
  const lastFailure = filterFailures(useStorage().filter).request;
  const failure = useLastFailure(
    lastFailure,
    (last) => (request.loaded && !enabling.underWay ? shownFailure(last, status) : null),
    (shown) => requestFailureText(t, shown),
  );
  // The end of each "Try again" is worth hearing, even when it is the same. When the screen opens,
  // on and off come almost at once, and bad news only after a wait.
  useAnnounceChange(
    known === null ? null : `${known.state} ${retries}`,
    known === null ? '' : filterStatusLine(t, known),
    {
      afterWait: known !== null && known.state !== 'on' && known.state !== 'off',
      // The card of the state, its live region, comes and goes with a request.
      onAndroid: pending !== null,
    },
  );
  const phase = pending === null ? 'none' : `${pending.kind} ${pending.phase}`;
  useAnnounceChange(
    request.loaded ? phase : null,
    pending === null ? '' : spokenRequest(t, pending),
    // What it is about shows in no live region. The rest does.
    { onAndroid: pending?.phase === 'waiting' },
  );

  if (view.state === 'unavailable') return null;

  function tryAgain() {
    setRetries((count) => count + 1);
    checkAgain();
  }

  function finishTurningOff() {
    setRetries((count) => count + 1);
    void enabling.finishTurningOff();
  }

  async function strengthenYoutube() {
    setBusy(true);
    if (pending?.kind === 'youtube') cancel();
    const turn = lastFailure.begin();
    const turnedOn = await turnYoutubeStrictOn(filterBridge);
    refresh();
    setBusy(false);
    // Nothing to say of a filter that is off, nor once it is on again.
    const isOff = filterView(filterBridge.status()).state === 'off';
    if (!turnedOn && !isOff) lastFailure.end(turn, 'youtubeOn');
  }

  function changeFilter(on: boolean) {
    if (on) void enabling.enable(youtubeStrict);
    else void ask('filter');
  }

  function changeYoutube(on: boolean) {
    if (on) void strengthenYoutube();
    else void ask('youtube');
  }

  async function confirmRequest() {
    request.closeConfirm();
    await request.confirm();
  }

  function open(action: string) {
    Linking.sendIntent(action).catch(() => undefined);
  }

  // Neither on nor off until the filter has answered: nothing to switch.
  const answers = view.state !== 'checking' && view.state !== 'unknown';
  const working = busy || enabling.busy || request.busy;
  const alwaysOn = vpn === null ? null : alwaysOnValue(vpn);
  const offer = filterOffer();
  // What the request is about stays on until it is confirmed, which the title says only when it
  // reads as on.
  const stays =
    pending !== null && view.state === 'on' && (pending.kind === 'filter' || youtubeStrict === true)
      ? pending.kind
      : null;
  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('filter.back')}
        title={t(stays === null ? 'filter.title' : `filter.request.stays.${stays}Title`)}
        intro={stays !== null}
        onBack={goBack}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {stays === null && (
          <FilterStatusCard
            view={view}
            busy={working}
            onEnable={() => void enabling.enable(youtubeStrict)}
            onCheck={tryAgain}
            onFinishTurningOff={finishTurningOff}
            onNetworkSettings={() => open(NETWORK_SETTINGS)}
          />
        )}
        {pending !== null && (
          <>
            <Text style={styles.note}>
              {t(
                stays === null
                  ? `filter.request.about.${pending.kind}`
                  : pending.phase === 'confirm'
                    ? 'filter.request.unanswered'
                    : 'filter.request.why',
              )}
            </Text>
            <RequestCountdown pending={pending} />
          </>
        )}
        {enabling.notice !== null && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
            {enableProblemText(t, enabling.notice)}
          </Text>
        )}
        {failure !== null && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
            {requestFailureText(t, failure)}
          </Text>
        )}
        <RowGroup>
          <SwitchRow
            title={t('filter.filter')}
            value={enabled}
            disabled={working || pending?.kind === 'filter' || !answers}
            icon={FilterIcon}
            onChange={changeFilter}
          />
          {vpn !== null && (
            <SwitchRow
              title={t('filter.youtubeStrict')}
              subtitle={t('filter.youtubeStrictHint')}
              icon={VideoIcon}
              value={youtubeStrict === true}
              disabled={working || !enabled || pending !== null}
              onChange={changeYoutube}
            />
          )}
        </RowGroup>
        {/* Under the switch and the buttons, so that none of them moves when it comes or goes. */}
        {enabling.awaitingAnswer && (
          <Text style={styles.notice}>{t('filter.screenTime.asked')}</Text>
        )}
        <View style={styles.notes}>
          <SectionLabel color={colors.text}>{t('filter.how')}</SectionLabel>
          {offer.notes.map((note) => (
            <Text key={note} style={styles.note}>
              {t(note)}
            </Text>
          ))}
        </View>
        {view.state === 'on' && pending === null && (
          <HintCard tone="quiet" icon={CountdownIcon}>
            {t('filter.delay')}
          </HintCard>
        )}
        {offer.tip !== null && (
          <HintCard tone="quiet" icon={InfoIcon}>
            {t(offer.tip)}
          </HintCard>
        )}
        <RowGroup>
          {vpn !== null && (
            <NavRow
              label={t('filter.alwaysOn')}
              value={alwaysOn === null ? undefined : t(`filter.value.${alwaysOn}`)}
              icon={SystemSettingsIcon}
              accessibilityRole="link"
              onPress={() => open(VPN_SETTINGS)}
            />
          )}
          {vpn !== null && showsUnusedAppsRow(vpn) && (
            <NavRow
              label={t('filter.unusedApps.label')}
              subtitle={t('filter.unusedApps.hint')}
              icon={SystemSettingsIcon}
              accessibilityRole="link"
              onPress={() => void filterBridge.openUnusedAppSettings()}
            />
          )}
          <NavRow
            label={t('filter.licenses')}
            icon={LicensesIcon}
            onPress={() => router.push('/licenses')}
          />
        </RowGroup>
        {vpn !== null && showsAlwaysOnGear(vpn) && (
          <HintCard tone="calm" icon={InfoIcon}>
            {t('filter.alwaysOnGear')}
          </HintCard>
        )}
        {vpn !== null && filterMeasureOn() && <FilterMeasure />}
      </ScrollView>
      {pending !== null && pending.phase !== 'expired' && (
        <View style={styles.footer}>
          {/* Over the other one, which keeps its place: a tap on it as the wait ends still cancels. */}
          {pending.phase === 'confirm' && (
            <Button
              variant="secondary"
              label={t('filter.request.confirmOpen')}
              disabled={working}
              onPress={request.openConfirm}
            />
          )}
          <Button
            icon={UndoIcon}
            label={t('filter.request.cancel')}
            // Confirmed, the request can no longer be taken back.
            disabled={request.busy}
            onPress={cancel}
          />
        </View>
      )}
      <FilterDisclosureSheet
        visible={enabling.disclosing}
        onAccept={() => void enabling.acceptInSheet(youtubeStrict)}
        onDecline={enabling.decline}
        onDismissed={enabling.sheetGone}
      />
      {pending !== null && (
        <ConfirmSheet
          visible={request.confirming}
          title={confirmTitle(t, pending)}
          confirmLabel={t('filter.request.confirm')}
          cancelLabel={t('filter.request.keep')}
          onConfirm={() => void confirmRequest()}
          onCancel={request.closeConfirm}
        />
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // With room at the sides for the wave: a scroll cuts at its edges.
  scroll: {
    flex: 1,
    marginHorizontal: -spacing.screen,
  },
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.l,
  },
  notice: {
    ...typography.body,
    color: colors.text,
  },
  notes: {
    gap: spacing.m,
  },
  note: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
}));
