import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { FilterWarning } from '@/domain/filter-state';
import { FilterIcon } from '@/ui/icons';
import { TagButton } from '@/ui/tag';

const LABELS = {
  inactive: 'home.filterInactive',
  unconfirmed: 'home.filterUnconfirmed',
} as const satisfies Record<FilterWarning, string>;

// Takes the place of the circle name in the home header while the filter is inactive or flust
// cannot confirm it, so home keeps its height and its fit on a 667 point phone. Neutral: no circle
// color, no red.
export function FilterChip({ warning }: { warning: FilterWarning }) {
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <TagButton
      icon={FilterIcon}
      label={t(LABELS[warning])}
      accessibilityHint={t('home.filterInactiveHint')}
      onPress={() => router.push('/filter')}
    />
  );
}
