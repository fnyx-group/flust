import { Puzzle } from '@/features/exercises/puzzle';
import { Senses } from '@/features/exercises/senses';
import { MomentFrame } from '@/features/moment/moment-frame';

// The exercises of the urge screen, without the urge. "Surfer l'envie" is not here: it starts with how
// strong the urge is.
export function MomentPuzzleScreen() {
  return (
    <MomentFrame>
      <Puzzle />
    </MomentFrame>
  );
}

export function MomentSensesScreen() {
  return (
    <MomentFrame>
      <Senses />
    </MomentFrame>
  );
}
