import { arrayOf, isRecord, parseJson } from '@/data/json-codec';
import { isWeekday } from '@/domain/local-time';
import { NO_ANSWERS, type HardMoment, type SuggestionAnswers } from '@/domain/reminder-suggestion';
import { SLOT_COUNT } from '@/domain/statistics';

export function encodeSuggestionAnswers(answers: SuggestionAnswers): string {
  return JSON.stringify(answers);
}

// An answer that cannot be read is left out, and the others are kept.
export function decodeSuggestionAnswers(text: string | null): SuggestionAnswers {
  const value = parseJson(text);
  if (!isRecord(value)) return NO_ANSWERS;
  return {
    answered: arrayOf(value.answered).flatMap(decodeMoment),
    day: Number.isSafeInteger(value.day) ? Number(value.day) : null,
  };
}

function decodeMoment(value: unknown): HardMoment[] {
  if (!isRecord(value)) return [];
  const { weekday, slot } = value;
  if (weekday !== null && !isWeekday(weekday)) return [];
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) {
    return [];
  }
  return [{ weekday, slot }];
}
