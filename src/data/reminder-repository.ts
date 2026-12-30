import type { Database } from '@/data/database';
import { decodeReminderSettings, encodeReminderSettings } from '@/data/reminder-settings-codec';
import { decodeSuggestionAnswers, encodeSuggestionAnswers } from '@/data/suggestion-answers-codec';
import { readSetting, SETTING_KEYS, writeSetting } from '@/data/setting-store';
import { attempt, type StorageError } from '@/data/storage-error';
import type { SuggestionAnswers } from '@/domain/reminder-suggestion';
import type { ReminderSettings } from '@/domain/reminders';
import { ok, type Result } from '@/domain/result';

const OPEN = 'open';
const ANSWERED = 'answered';

export type ReminderStorageError = StorageError;

export type ReminderRepository = {
  load(): Promise<Result<ReminderSettings, ReminderStorageError>>;
  save(settings: ReminderSettings): Promise<Result<void, ReminderStorageError>>;
  // Whether flust opened the system's prompt for notifications and has had no answer yet. Kept, since
  // flust can be killed with the prompt up, and Android then reads as if the person had refused.
  loadPromptOpen(): Promise<Result<boolean, ReminderStorageError>>;
  savePromptOpen(open: boolean): Promise<Result<void, ReminderStorageError>>;
  // What was answered to the reminders suggested from the statistics.
  loadAnswers(): Promise<Result<SuggestionAnswers, ReminderStorageError>>;
  // `accepted` holds the settings with the reminder of a yes, stored with the answer or not at all.
  saveAnswers(
    answers: SuggestionAnswers,
    accepted: ReminderSettings | null,
  ): Promise<Result<void, ReminderStorageError>>;
};

export function createReminderRepository(db: Database): ReminderRepository {
  return {
    load: () =>
      attempt(async () =>
        ok(decodeReminderSettings(await readSetting(db, SETTING_KEYS.reminders))),
      ),
    save: (settings) =>
      attempt(async () => {
        await db.transaction((tx) =>
          writeSetting(tx, SETTING_KEYS.reminders, encodeReminderSettings(settings)),
        );
        return ok(undefined);
      }),

    loadPromptOpen: () =>
      attempt(async () => ok((await readSetting(db, SETTING_KEYS.reminderPrompt)) === OPEN)),

    savePromptOpen: (open) =>
      attempt(async () => {
        await db.transaction((tx) =>
          writeSetting(tx, SETTING_KEYS.reminderPrompt, open ? OPEN : ANSWERED),
        );
        return ok(undefined);
      }),

    loadAnswers: () =>
      attempt(async () =>
        ok(decodeSuggestionAnswers(await readSetting(db, SETTING_KEYS.reminderSuggestion))),
      ),

    saveAnswers: (answers, accepted) =>
      attempt(async () => {
        await db.transaction(async (tx) => {
          await writeSetting(tx, SETTING_KEYS.reminderSuggestion, encodeSuggestionAnswers(answers));
          if (accepted !== null) {
            await writeSetting(tx, SETTING_KEYS.reminders, encodeReminderSettings(accepted));
          }
        });
        return ok(undefined);
      }),
  };
}
