import { useState } from 'react';
import { Keyboard, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { StoredPerson } from '@/data/trusted-person-codec';
import {
  parseTrustedPerson,
  PERSON_MESSAGE_MAX_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NUMBER_MAX_LENGTH,
} from '@/domain/trusted-person';
import { EditorShell } from '@/features/profile/editor-shell';
import { EntriesUnavailable } from '@/features/profile/entries-unavailable';
import { useStorage } from '@/features/storage/storage-context';
import { defaultMessage } from '@/features/trusted-person/default-message';
import { useTrustedPerson } from '@/features/trusted-person/use-trusted-person';
import { TextField } from '@/ui/text-field';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export function TrustedPersonScreen() {
  const { t } = useTranslation();
  const { state, retry } = useTrustedPerson(useStorage().trustedPerson);
  if (state.status === 'loading') return <EntriesUnavailable message={null} />;
  if (state.status === 'failed') {
    return <EntriesUnavailable message={t('trustedPerson.loadFailed')} onRetry={retry} />;
  }
  return <TrustedPersonEditor person={state.person} />;
}

// No suggestion of the system, and nothing for it to keep: neither the phone's own details nor the
// ones typed here.
const PRIVATE = {
  autoComplete: 'off',
  importantForAutofill: 'no',
  textContentType: 'none',
} as const;
const AS_TYPED = { autoCorrect: false, spellCheck: false } as const;

// Everything is typed by the person: flust has no access to the contacts, and asks for none.
function TrustedPersonEditor({ person: stored }: { person: StoredPerson }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const storage = useStorage();
  const unreadable = stored === 'unreadable';
  const person = unreadable ? null : stored;
  // The one in the field as the screen opened: the language can change while it is open.
  const [offered] = useState(() => defaultMessage(t));
  const [original] = useState({
    name: person?.name ?? '',
    number: person?.number.written ?? '',
    message: person?.message ?? offered,
  });
  const [written, setWritten] = useState<typeof original>(original);
  const change = (part: Partial<typeof original>) =>
    setWritten((previous) => ({ ...previous, ...part }));
  const dirty =
    written.name !== original.name ||
    written.number !== original.number ||
    written.message !== original.message;
  const filled = written.name.trim() !== '' && written.number.trim() !== '';

  async function save(): Promise<string | null> {
    // The text of flust is not kept as the person's own, so that it follows the language.
    const message = written.message.trim() === offered ? '' : written.message;
    const parsed = parseTrustedPerson({ ...written, message });
    if (!parsed.ok) {
      // The keyboard and the reason would leave no room for the field, with large text.
      Keyboard.dismiss();
      return t(`trustedPerson.errors.${parsed.error}`);
    }
    const saved = await storage.trustedPerson.save(parsed.value);
    return saved.ok ? null : t('trustedPerson.errors.save-failed');
  }

  async function remove(): Promise<string | null> {
    const removed = await storage.trustedPerson.remove();
    return removed.ok ? null : t('trustedPerson.errors.remove-failed');
  }

  return (
    <EditorShell
      title={t('trustedPerson.title')}
      dirty={dirty}
      canSave={dirty && filled}
      save={save}
      backTo="/settings"
      removal={
        stored === null
          ? undefined
          : {
              label: t('trustedPerson.remove'),
              confirm: {
                title:
                  person === null
                    ? t('trustedPerson.removeConfirm.unreadable')
                    : t('trustedPerson.removeConfirm.title', { name: person.name }),
                cancel: t('trustedPerson.removeConfirm.cancel'),
                confirm: t('trustedPerson.removeConfirm.confirm'),
              },
              run: remove,
            }
      }
    >
      {unreadable && <Text style={styles.unreadable}>{t('trustedPerson.unreadable')}</Text>}
      <Text style={styles.text}>{t('trustedPerson.intro')}</Text>
      <TextField
        {...PRIVATE}
        {...AS_TYPED}
        label={t('trustedPerson.name')}
        accessibilityLabel={t('trustedPerson.name')}
        autoCapitalize="words"
        value={written.name}
        maxLength={PERSON_NAME_MAX_LENGTH}
        onChangeText={(name) => change({ name })}
      />
      <TextField
        {...PRIVATE}
        {...AS_TYPED}
        label={t('trustedPerson.number')}
        accessibilityLabel={t('trustedPerson.number')}
        keyboardType="phone-pad"
        value={written.number}
        maxLength={PERSON_NUMBER_MAX_LENGTH}
        onChangeText={(number) => change({ number })}
      />
      <View style={styles.message}>
        <TextField
          {...PRIVATE}
          multiline
          submitBehavior="blurAndSubmit"
          label={t('trustedPerson.message')}
          accessibilityLabel={t('trustedPerson.message')}
          accessibilityHint={t('trustedPerson.messageHelp')}
          placeholder={offered}
          value={written.message}
          maxLength={PERSON_MESSAGE_MAX_LENGTH}
          onChangeText={(message) => change({ message })}
        />
        <Text style={styles.text}>{t('trustedPerson.messageHelp')}</Text>
      </View>
      <Text style={styles.text}>{t('trustedPerson.privacy')}</Text>
    </EditorShell>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  text: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
  unreadable: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
  message: {
    gap: spacing.s,
  },
}));
