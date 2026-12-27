import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { requestReminderSync } from '@/features/reminders/sync-requests';
import { ChoiceScreen } from '@/features/settings/choice-screen';
import { languageLabel } from '@/features/settings/labels';
import { useSavedChoice } from '@/features/settings/use-saved-choice';
import { useStorage } from '@/features/storage/storage-context';
import { i18n } from '@/lib/i18n';
import {
  DEVICE_LANGUAGE,
  getDeviceLanguage,
  languageOf,
  supportedLanguages,
  toPreference,
  type LanguagePreference,
} from '@/lib/i18n/language';
import { DeviceIcon } from '@/ui/icons';

const LANGUAGES: readonly LanguagePreference[] = [DEVICE_LANGUAGE, ...supportedLanguages];

export function LanguageScreen() {
  const { t } = useTranslation();
  const storage = useStorage();
  const [language, setLanguage] = useState<LanguagePreference | null>(null);

  // A read that ends late never replaces a choice made here.
  useEffect(() => {
    void storage.settings.loadLanguage().then((result) => {
      if (result.ok) setLanguage((known) => known ?? toPreference(result.value));
    });
  }, [storage]);

  const { choose, failure } = useSavedChoice<LanguagePreference>({
    save: (next) => storage.settings.saveLanguage(next),
    apply: async (next) => {
      setLanguage(next);
      await i18n.changeLanguage(languageOf(next, getDeviceLanguage()));
      requestReminderSync();
    },
    failure: 'settings.languageSaveFailed',
  });

  return (
    <ChoiceScreen
      label={t('settings.language')}
      title={t('settings.languageScreen.title')}
      options={LANGUAGES.map((choice) => ({
        key: choice,
        label: languageLabel(t, choice),
        icon: choice === DEVICE_LANGUAGE ? DeviceIcon : undefined,
      }))}
      chosen={language}
      onChoose={(next) => void choose(next)}
      failure={failure === null ? null : t(failure)}
    />
  );
}
