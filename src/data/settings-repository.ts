import type { Database } from '@/data/database';
import { readSetting, SETTING_KEYS, writeSetting } from '@/data/setting-store';
import { attempt, type StorageError } from '@/data/storage-error';
import { ok, type Result } from '@/domain/result';

export type SettingsStorageError = StorageError;

// The language, the theme and the breathing rhythm are stored as written. Storage does not know which
// ones exist: the feature that applies them validates them, and anything unknown reads as no choice.
export type SettingsRepository = {
  loadLanguage(): Promise<Result<string | null, SettingsStorageError>>;
  saveLanguage(language: string): Promise<Result<void, SettingsStorageError>>;
  loadTheme(): Promise<Result<string | null, SettingsStorageError>>;
  saveTheme(theme: string): Promise<Result<void, SettingsStorageError>>;
  loadBreathingRhythm(): Promise<Result<string | null, SettingsStorageError>>;
  saveBreathingRhythm(rhythm: string): Promise<Result<void, SettingsStorageError>>;
  // Whether the plans and the reasons are hidden on the urge screen. They show until the person hides
  // them. A value that is not one of ours hides them: what it meant is not known, and showing them to
  // someone else cannot be undone.
  loadPlansHidden(): Promise<Result<boolean, SettingsStorageError>>;
  savePlansHidden(hidden: boolean): Promise<Result<void, SettingsStorageError>>;
  // The local day the low mood card was closed on, or null when it never was or the value
  // cannot be read.
  loadLowMoodDismissedDay(): Promise<Result<number | null, SettingsStorageError>>;
  saveLowMoodDismissedDay(day: number): Promise<Result<void, SettingsStorageError>>;
};

const SHOWN = 'shown';
const HIDDEN = 'hidden';

export function createSettingsRepository(db: Database): SettingsRepository {
  function load(key: string): Promise<Result<string | null, SettingsStorageError>> {
    return attempt(async () => ok(await readSetting(db, key)));
  }

  function save(key: string, value: string): Promise<Result<void, SettingsStorageError>> {
    return attempt(async () => {
      await db.transaction((tx) => writeSetting(tx, key, value));
      return ok(undefined);
    });
  }

  return {
    loadLanguage: () => load(SETTING_KEYS.language),
    saveLanguage: (language) => save(SETTING_KEYS.language, language),
    loadTheme: () => load(SETTING_KEYS.theme),
    saveTheme: (theme) => save(SETTING_KEYS.theme, theme),
    loadBreathingRhythm: () => load(SETTING_KEYS.breathingRhythm),
    saveBreathingRhythm: (rhythm) => save(SETTING_KEYS.breathingRhythm, rhythm),
    async loadPlansHidden() {
      const value = await load(SETTING_KEYS.plansAndReasons);
      return value.ok ? ok(value.value !== null && value.value !== SHOWN) : value;
    },
    savePlansHidden: (hidden) => save(SETTING_KEYS.plansAndReasons, hidden ? HIDDEN : SHOWN),
    async loadLowMoodDismissedDay() {
      const value = await load(SETTING_KEYS.lowMoodDismissedDay);
      return value.ok ? ok(parseDay(value.value)) : value;
    },
    saveLowMoodDismissedDay: (day) => save(SETTING_KEYS.lowMoodDismissedDay, String(day)),
  };
}

function parseDay(value: string | null): number | null {
  if (value === null || !/^-?\d+$/.test(value)) return null;
  const day = Number(value);
  return Number.isSafeInteger(day) ? day : null;
}
