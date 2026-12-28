import { useTranslation } from 'react-i18next';

import { filterView, filterWarning } from '@/domain/filter-state';
import { useFilterStatus } from '@/features/filter/use-filter-status';
import { useRouter } from '@/features/navigation/use-router';
import { TagButton } from '@/ui/tag';

const LABELS = {
  on: 'home.filterOn',
  inactive: 'home.filterInactive',
  'no-answer': 'home.filterNoAnswer',
  lockdown: 'home.filterLockdown',
  unconfirmed: 'home.filterUnconfirmed',
} as const;

// At the end of the home header. It says that the filter is on only when the filter screen says so
// too, and shows a wanted filter that does not protect, that no resolver answers, or that flust
// cannot confirm. In every other case, such as a filter that is off or still being checked, home says
// nothing of it.
export function FilterChip() {
  const router = useRouter();
  const { t } = useTranslation();
  const view = filterView(useFilterStatus().status);
  const state = view.state === 'on' ? view.state : filterWarning(view);
  if (state === null) return null;
  return (
    <TagButton
      label={t(LABELS[state])}
      caution={state !== 'on'}
      accessibilityHint={t('home.filterHint')}
      onPress={() => router.push('/filter')}
    />
  );
}
