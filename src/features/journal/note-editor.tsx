import { usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  canSaveDraft,
  draftOf,
  hasUnsavedChanges,
  insertPrompt,
  NOTE_BODY_MAX_LENGTH,
  NOTE_TITLE_MAX_LENGTH,
  noteWrittenAt,
  type Note,
  type NoteDraft,
} from '@/domain/journal';
import { dateOfDay, localDayNumber, utcToLocal } from '@/domain/local-time';
import { ClockContext, useClock } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { noteDateTime } from '@/features/journal/labels';
import { NotePrompts } from '@/features/journal/note-prompts';
import { noteTitleScale } from '@/features/journal/note-title';
import { useGoBack } from '@/features/navigation/use-go-back';
import {
  saveNote,
  SAVE_NOTE_ERROR_MESSAGES,
  type SaveNoteError,
} from '@/features/journal/save-note';
import { deviceCalendar, deviceOffsetAt } from '@/features/shared/device-time';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { useStorage } from '@/features/storage/storage-context';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { IconButton } from '@/ui/icon-button';
import { CheckIcon, CloseIcon } from '@/ui/icons';
import { KeyboardScreen, useFollowedField, useFollowedScroll } from '@/ui/keyboard-screen';
import { DeleteRow } from '@/ui/nav-row';
import { PrivateLine } from '@/ui/private-line';
import { RowGroup } from '@/ui/row-group';
import { scaledType } from '@/ui/scaled-type';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// Ticks fall on the minute.
const CLOCK_ANCHOR = 0;

type EditorError = SaveNoteError | 'delete-failed' | 'prompt-too-long';

const ERROR_MESSAGES = {
  ...SAVE_NOTE_ERROR_MESSAGES,
  'delete-failed': 'journal.note.errors.delete-failed',
  'prompt-too-long': 'journal.note.errors.prompt-too-long',
} as const satisfies Record<EditorError, string>;

type Sheet = { kind: 'leave'; leave: () => void } | { kind: 'delete' } | null;

// `note` is null for a new note. Every way out, the close button, Android back or a gesture, asks
// first when there are unsaved changes, and nothing can leave while a save or a delete runs. A new
// note that is still empty leaves without asking and is never saved. Only the prompts stay above
// the keyboard; the rest scrolls with the text.
export function NoteEditor({ note }: { note: Note | null }) {
  const { colors } = useTheme();
  const styles = useStyles();
  // The note can open alone, from a link at launch: closing it then shows the journal.
  const closeNote = useGoBack('/journal');
  const closeSaved = useGoBack('/journal', { afterSave: true });
  const { t } = useTranslation();
  const storage = useStorage();
  const [clock] = useState(() => createMinuteClock(CLOCK_ANCHOR, nativeClockDeps));
  const [draft, setDraft] = useState<NoteDraft>(() => draftOf(note));
  const [busy, setBusy] = useState(false);
  // Set once the screen may close without asking: after a save, a delete or a discard.
  const [done, setDone] = useState(false);
  const [error, setError] = useState<EditorError | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const working = useRef(false);
  const body = useRef<TextInputInstance>(null);
  const { width, fontScale } = useWindowDimensions();
  const titleScale = noteTitleScale(note?.title ?? '', width - 2 * spacing.screen, fontScale);
  const bodyLine = typography.prose.lineHeight * useTextScale();
  const follow = useFollowedScroll(useReduceMotion() !== false);
  const followTitle = useFollowedField(
    follow,
    draft.title,
    typography.screenTitle.lineHeight * titleScale,
  );
  const followBody = useFollowedField(follow, draft.body, bodyLine);

  const saved = draftOf(note);
  const dirty = hasUnsavedChanges(saved, draft);
  const canSave = canSaveDraft(saved, draft);

  // working, not busy: a way out taken in the same frame as Save would still see busy false.
  const allowRemove = usePreventRemove(busy || (dirty && !done), ({ repeat }) => {
    if (!working.current) setSheet({ kind: 'leave', leave: repeat });
  });

  function change(next: Partial<NoteDraft>) {
    setError(null);
    setDraft((previous) => ({ ...previous, ...next }));
  }

  // Android reads the message through its live region; iOS has no live regions, so it is
  // announced there.
  function showError(failure: EditorError) {
    setError(failure);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t(ERROR_MESSAGES[failure]));
    }
  }

  // busy and done drive usePreventRemove: they change in the same handler as allowRemove, so the
  // prop and the prevention state stay in sync. working stays set, so nothing else starts.
  function close() {
    setBusy(false);
    setDone(true);
    allowRemove();
    closeSaved();
  }

  // `asNew` saves the text of a note deleted meanwhile as a new note.
  async function save(asNew = false) {
    if (working.current || !canSave) return;
    working.current = true;
    setBusy(true);
    setError(null);
    const existing = asNew ? null : note;
    const result = await saveNote(storage.journal, existing, draft, Date.now(), deviceOffsetAt);
    if (result.ok) {
      close();
      return;
    }
    working.current = false;
    setBusy(false);
    showError(result.error);
  }

  async function remove() {
    setSheet(null);
    if (working.current || note === null) return;
    working.current = true;
    setBusy(true);
    setError(null);
    const result = await storage.journal.remove(note.id);
    if (result.ok) {
      close();
      return;
    }
    working.current = false;
    setBusy(false);
    showError('delete-failed');
  }

  function discard(leave: () => void) {
    setSheet(null);
    setDone(true);
    leave();
  }

  // The cursor goes after the starter, ready to write. The text field takes the new value on the
  // next frame, so the selection waits for it.
  function insert(starter: string) {
    const next = insertPrompt(draft.body, starter);
    if (!next.ok) {
      showError('prompt-too-long');
      return;
    }
    change({ body: next.value });
    requestAnimationFrame(() => writeAtEnd(next.value));
  }

  function writeAtEnd(text: string) {
    body.current?.focus();
    body.current?.setSelection(text.length, text.length);
    followBody.sentToEnd();
  }

  return (
    <ClockContext value={clock}>
      <KeyboardScreen
        follow={follow}
        contentContainerStyle={styles.content}
        header={
          <View style={styles.header}>
            <IconButton
              accessibilityLabel={t('journal.note.close')}
              icon={CloseIcon}
              disabled={busy}
              onPress={closeNote}
            />
            <Button
              variant="compact"
              icon={CheckIcon}
              label={t('journal.note.save')}
              onPress={() => void save()}
              disabled={busy || !canSave}
            />
          </View>
        }
        footer={
          <View style={styles.footer}>
            {error !== null && (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
                {t(ERROR_MESSAGES[error])}
              </Text>
            )}
            {error === 'note-missing' && (
              <Button
                variant="secondary"
                label={t('journal.note.saveAsNew')}
                disabled={busy}
                onPress={() => void save(true)}
              />
            )}
            <NotePrompts onInsert={insert} />
          </View>
        }
        overlay={
          <>
            <ConfirmSheet
              visible={sheet?.kind === 'leave'}
              title={t('journal.note.leave.title')}
              message={t(
                note === null ? 'journal.note.leave.messageNew' : 'journal.note.leave.message',
              )}
              cancelLabel={t('journal.note.leave.keep')}
              confirmLabel={t('journal.note.leave.discard')}
              onCancel={() => setSheet(null)}
              onConfirm={() => {
                if (sheet?.kind === 'leave') discard(sheet.leave);
              }}
            />
            <ConfirmSheet
              visible={sheet?.kind === 'delete'}
              title={t('journal.note.deleteConfirm.title')}
              message={t('journal.note.deleteConfirm.message')}
              cancelLabel={t('journal.note.deleteConfirm.cancel')}
              confirmLabel={t('journal.note.deleteConfirm.confirm')}
              destructive
              onCancel={() => setSheet(null)}
              onConfirm={() => void remove()}
            />
          </>
        }
      >
        {note === null ? <CurrentDateTime /> : <WrittenDateTime note={note} />}
        <TitleField
          value={draft.title}
          scale={titleScale}
          {...followTitle.handlers}
          onChangeText={(title) => change({ title })}
          onSubmitEditing={() => body.current?.focus()}
        />
        <TextInput
          ref={body}
          accessibilityLabel={t('journal.note.bodySpoken')}
          placeholder={t('journal.note.bodyPlaceholder')}
          placeholderTextColor={colors.muted}
          value={draft.body}
          maxLength={NOTE_BODY_MAX_LENGTH}
          onChangeText={(text) => change({ body: text })}
          {...followBody.handlers}
          multiline
          scrollEnabled={false}
          textAlignVertical="top"
          selectionColor={colors.accent}
          style={styles.body}
        />
        <Pressable
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          focusable={false}
          onPress={() => writeAtEnd(draft.body)}
          style={styles.rest}
        />
        {note !== null && (
          <View style={styles.after}>
            <PrivateLine text={t('journal.private')} />
            <RowGroup>
              <DeleteRow
                label={t('journal.note.delete')}
                disabled={busy}
                onPress={() => setSheet({ kind: 'delete' })}
              />
            </RowGroup>
          </View>
        )}
      </KeyboardScreen>
    </ClockContext>
  );
}

type TitleFieldProps = Pick<
  TextInputProps,
  'onSubmitEditing' | 'onFocus' | 'onBlur' | 'onSelectionChange' | 'onLayout'
> & {
  value: string;
  scale: number;
  onChangeText: (title: string) => void;
};

// Drawn as the title of the screen, on several lines when it needs them, in one style: the italic
// of the app's own titles is not for what a person writes. The return key goes to the text. A pasted
// \r or \n becomes a space at once, and the other line separators do when the note is saved.
function TitleField({ value, scale, onChangeText, ...handlers }: TitleFieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <TextInput
      {...handlers}
      accessibilityLabel={t('journal.note.titleSpoken')}
      placeholder={t('journal.note.titlePlaceholder')}
      placeholderTextColor={colors.muted}
      value={value}
      maxLength={NOTE_TITLE_MAX_LENGTH}
      onChangeText={(title) => onChangeText(title.replace(/[\r\n]/g, ' '))}
      multiline
      scrollEnabled={false}
      returnKeyType="next"
      submitBehavior="submit"
      selectionColor={colors.accent}
      allowFontScaling={false}
      style={[scaledType(typography.screenTitle, scale), styles.title]}
    />
  );
}

// A new note is dated when it is first saved, so the header follows the clock until then. A
// component of its own, so that the clock ticks re-render nothing else.
function CurrentDateTime() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const [{ hour12 }] = useState(deviceCalendar);
  const now = useClock((at) => at);
  const local = utcToLocal(now, deviceOffsetAt);
  const year = dateOfDay(localDayNumber(now, deviceOffsetAt)).year;
  return <Text style={styles.date}>{noteDateTime(t, i18n.language, local, year, hour12)}</Text>;
}

// An existing note shows the time it was written at, with the UTC offset of that moment, so it
// reads the same after travel. The year shows when it is not the current one.
function WrittenDateTime({ note }: { note: Note }) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const [{ hour12 }] = useState(deviceCalendar);
  const year = useClock((at) => dateOfDay(localDayNumber(at, deviceOffsetAt)).year);
  return (
    <Text style={styles.date}>
      {noteDateTime(t, i18n.language, noteWrittenAt(note), year, hour12)}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
    marginBottom: spacing.xxl,
  },
  content: {
    flexGrow: 1,
    gap: spacing.m,
    paddingBottom: spacing.xl,
  },
  date: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  title: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
    color: colors.text,
  },
  body: {
    ...typography.prose,
    minHeight: sizes.touchTarget,
    paddingTop: 0,
    paddingBottom: 0,
    color: colors.text,
  },
  // The free space under the text, where a tap goes on writing. The field itself is only as high as
  // its text, so that its end is where the person writes.
  rest: {
    flexGrow: 1,
  },
  after: {
    gap: spacing.l,
    paddingTop: spacing.m,
  },
  footer: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
  error: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
}));
