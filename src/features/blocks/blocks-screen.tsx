import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { EVERYTHING, isNothing, unblockRequest } from '@/domain/app-blocks';
import { FULL_REQUEST_MS } from '@/domain/filter-request';
import type { AppBlocks } from '@/features/blocks/app-blocks';
import { blocksFailures } from '@/features/blocks/blocks-failures';
import { BlocksState } from '@/features/blocks/blocks-state';
import {
  aboutRequest,
  blocksStatusLine,
  chooseProblemText,
  pickerWords,
  unblockFailureText,
  unblockTitle,
} from '@/features/blocks/labels';
import { useAppBlocks, useBlocksStatus } from '@/features/blocks/use-app-blocks';
import { useUnblockRequest } from '@/features/blocks/use-unblock-request';
import { watchFilterStatus } from '@/features/filter/filter-changes';
import { requestLine } from '@/features/filter/labels';
import { RequestCountdown } from '@/features/filter/request-countdown';
import { RequestFooter } from '@/features/filter/request-footer';
import { useAnnounceChange } from '@/features/filter/use-announce-change';
import { useLastFailure } from '@/features/filter/use-last-failure';
import { useLock } from '@/features/lock/lock-context';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { MoreRow } from '@/ui/more-row';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

const NOTES = ['blocks.what', 'blocks.delay'] as const;

// Behind "Learn more".
const MORE = ['blocks.sites', 'blocks.brake', 'blocks.backup', 'blocks.access'] as const;

// The apps, categories and sites blocked on an iPhone (docs/decisions/0071-block-apps-on-iphone.md).
// What is added is blocked at once. What is taken out waits 20 minutes, then is asked once more.
export function BlocksScreen() {
  const blocks = useAppBlocks();
  return blocks === null ? null : <Blocks blocks={blocks} />;
}

function Blocks({ blocks }: { blocks: AppBlocks }) {
  const styles = useStyles();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  const lock = useLock();
  const { status, refresh } = useBlocksStatus();
  const { view, held } = status ?? blocks.status();
  const stored = useUnblockRequest(blocks);
  const { requests, request, phase } = stored;
  const progress = useSyncExternalStore(watchFilterStatus, blocks.progress);
  const [retries, setRetries] = useState(0);

  // With nothing blocked, a request has nothing left to wait for, nor has one that was applied and
  // that flust cannot confirm: the state says it, and offers to check it.
  const off = view.state === 'off' || view.state === 'unconfirmed-off';
  const over = request !== null && off;
  useEffect(() => {
    if (over) requests.cancel();
  }, [over, requests]);
  const known = view.state === 'on' || view.state === 'voided';
  useEffect(() => {
    if (known) requests.compare(held);
  }, [known, held, stored.key, stored.busy, requests]);

  // Left or covered, the screen takes back a wish that waits for Apple's dialog: the picker would
  // open over another one.
  const inFront = useRef(false);
  useFocusEffect(
    useCallback(() => {
      inFront.current = true;
      return () => {
        inFront.current = false;
        blocks.withdraw();
      };
    }, [blocks]),
  );

  const failures = blocksFailures(useStorage().blocks);
  const problem = useLastFailure(
    failures.choosing,
    (last) => (progress === 'idle' ? last : null),
    (shown) => chooseProblemText(t, shown),
  );
  // Only once the request is known: one that expired since takes its failure with it.
  const failure = useLastFailure(
    failures.request,
    (last) => (stored.loaded ? last : null),
    (shown) => unblockFailureText(t, shown),
  );
  const statusLine = blocksStatusLine(t, view);
  const awaitingAnswer = progress === 'waiting';
  useAnnounceChange(view.state === 'checking' ? null : `${statusLine} ${retries}`, statusLine, {
    afterWait: view.state !== 'on' && view.state !== 'off',
  });
  useAnnounceChange(
    awaitingAnswer ? 'asked' : 'none',
    awaitingAnswer ? t('filter.screenTime.asked') : '',
  );
  useAnnounceChange(
    stored.loaded ? (phase?.phase ?? 'none') : null,
    request === null || phase === null
      ? ''
      : [phase.phase === 'waiting' && aboutRequest(t, request), requestLine(t, phase)]
          .filter(Boolean)
          .join(' '),
  );

  async function choose() {
    const turn = failures.choosing.begin();
    const outcome = await blocks.choose({
      systemScreen: (task) => lock.withSystemScreen(task),
      dialog: async (open) => (inFront.current ? lock.withFileDialog(open) : 'locked'),
      words: pickerWords(t),
      pending: requests.known,
      beforeAdding: requests.beforeAdding,
    });
    refresh();
    if (outcome === null) return;
    if ('problem' in outcome) {
      failures.choosing.end(turn, outcome.problem);
      return;
    }
    // Read again: the wait went on while the picker was open, and may have ended.
    const pending = requests.latest();
    const next = unblockRequest(outcome.held, outcome.chosen, pending);
    // Nothing was added, so what waits to be unblocked is still everything.
    const stays = outcome.full && pending?.removal === EVERYTHING;
    if (next === null) {
      if (pending !== null) requests.cancel();
    } else if (!stays) {
      await requests.ask(next);
    }
    if (outcome.full) failures.choosing.end(turn, 'too-many-swapped');
  }

  // These two take back a wish that waits for Apple's dialog, which may never be answered: a request
  // that is ready must not expire meanwhile.
  function openConfirm() {
    blocks.withdraw();
    stored.openConfirm();
  }

  function unblockAll() {
    blocks.withdraw();
    void requests.ask({ removal: EVERYTHING, leftMs: FULL_REQUEST_MS });
  }

  async function checkAccess() {
    const turn = failures.choosing.begin();
    const found = await blocks.checkAccess((task) => lock.withSystemScreen(task));
    refresh();
    if (found !== null) failures.choosing.end(turn, found);
  }

  function checkAgain() {
    setRetries((count) => count + 1);
    blocks.checkAgain();
  }

  async function confirm() {
    stored.closeConfirm();
    await requests.confirm();
    refresh();
  }

  const working = stored.busy || progress !== 'idle';
  // A wish that only waits for Apple's dialog can still be taken back.
  const tooLate = stored.busy || progress === 'working';
  const answers = view.state !== 'checking' && view.state !== 'unknown';
  // What the request is about stays blocked until it is confirmed, which the title says only when it
  // reads as on.
  const stays = request !== null && view.state === 'on';
  const empty = isNothing(held);
  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('blocks.back')}
        title={t(stays ? 'blocks.request.staysTitle' : 'blocks.title')}
        intro={stays}
        onBack={goBack}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {!stays && (
          <BlocksState
            status={{ view, held }}
            busy={working}
            onChoose={() => void choose()}
            onCheckAccess={() => void checkAccess()}
            onCheckAgain={checkAgain}
          />
        )}
        {request !== null && phase !== null && (
          <>
            <Text style={styles.note}>{aboutRequest(t, request)}</Text>
            <Text style={styles.note}>
              {t(phase.phase === 'confirm' ? 'filter.request.unanswered' : 'filter.request.why')}
            </Text>
            <RequestCountdown pending={phase} />
          </>
        )}
        {problem !== null && (
          <Text accessibilityRole="alert" style={styles.notice}>
            {chooseProblemText(t, problem)}
          </Text>
        )}
        {failure !== null && (
          <Text accessibilityRole="alert" style={styles.notice}>
            {unblockFailureText(t, failure)}
          </Text>
        )}
        <RowGroup>
          <NavRow
            label={t(empty ? 'blocks.choose' : 'blocks.change')}
            disabled={working || !answers}
            onPress={() => void choose()}
          />
          {!empty && !off && request === null && (
            <NavRow
              label={t('blocks.unblockAll')}
              disabled={tooLate || !answers}
              onPress={unblockAll}
            />
          )}
          {empty && view.state === 'inactive' && (
            <NavRow
              label={t('blocks.forget')}
              disabled={working}
              onPress={() => void blocks.forget().then(refresh)}
            />
          )}
        </RowGroup>
        {/* Under the rows, so that none of them moves when it comes or goes. */}
        {awaitingAnswer && <Text style={styles.notice}>{t('filter.screenTime.asked')}</Text>}
        <View style={styles.notes}>
          {NOTES.map((note) => (
            <Text key={note} style={styles.note}>
              {t(note)}
            </Text>
          ))}
        </View>
        <RowGroup>
          <MoreRow label={t('filter.more')} texts={MORE.map((text) => t(text))} />
        </RowGroup>
      </ScrollView>
      {phase !== null && (
        <RequestFooter
          phase={phase.phase}
          working={tooLate}
          busy={stored.busy}
          onConfirm={openConfirm}
          onCancel={requests.cancel}
        />
      )}
      {request !== null && (
        <ConfirmSheet
          visible={stored.confirming}
          title={unblockTitle(t, request)}
          confirmLabel={t('blocks.request.confirm')}
          cancelLabel={t('filter.request.keep')}
          onConfirm={() => void confirm()}
          onCancel={stored.closeConfirm}
        />
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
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
}));
