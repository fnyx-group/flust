import type { Result } from '@/domain/result';

type SavedChoiceDeps<Choice> = {
  save: (choice: Choice) => Promise<Result<void, unknown>>;
  // Runs only once the choice is stored, and only while it is still the latest one.
  apply: (choice: Choice) => Promise<void> | void;
  isLatest: () => boolean;
};

export type SavedChoiceOutcome = 'applied' | 'save-failed' | 'superseded';

// For the language and the theme. Stored first and applied once stored, so the one shown is always
// the one the next launch will use. A choice overtaken by a newer one changes nothing.
export async function saveChoice<Choice>(
  { save, apply, isLatest }: SavedChoiceDeps<Choice>,
  choice: Choice,
): Promise<SavedChoiceOutcome> {
  const saved = await save(choice);
  if (!isLatest()) return 'superseded';
  if (!saved.ok) return 'save-failed';
  await apply(choice);
  return 'applied';
}
