import { initial } from '@/data/migrations/0001-initial';
import { onboarding } from '@/data/migrations/0002-onboarding';
import { lapsesAndUrges } from '@/data/migrations/0003-lapses-and-urges';
import { checkIns } from '@/data/migrations/0004-check-ins';
import { journalNotes } from '@/data/migrations/0005-journal-notes';
import { planIdentity } from '@/data/migrations/0006-plan-identity';
import { videos } from '@/data/migrations/0007-videos';
import type { Migration } from '@/data/migrations/migration';

// Append only. A released migration is never edited: devices have already applied it.
export const MIGRATIONS: readonly Migration[] = [
  initial,
  onboarding,
  lapsesAndUrges,
  checkIns,
  journalNotes,
  planIdentity,
  videos,
];
