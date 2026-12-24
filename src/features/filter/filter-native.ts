import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { FilterRepository } from '@/data/filter-repository';
import { screenTimeBridge } from '@/data/native/screen-time-filter';
import { createVpnFilter, type AppFilter } from '@/features/filter/app-filter';
import { createFilterBridge, type NativeFilter } from '@/features/filter/filter-bridge';
import { filterStatusChanged } from '@/features/filter/filter-changes';
import { filterNotificationWords } from '@/features/filter/labels';
import { createScreenTimeFilter } from '@/features/filter/screen-time-filter';
import { i18n } from '@/lib/i18n';

// The Android filter of modules/flust-filter. Null elsewhere, which the bridge reads as unavailable:
// the module of the same name on iOS has other functions (data/native/screen-time-filter.ts).
export const filterBridge = createFilterBridge(
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeFilter>('FlustFilter') : null,
  () => filterNotificationWords(i18n.t),
);

const vpnFilter = createVpnFilter(filterBridge);
const screenTimeFilters = new WeakMap<FilterRepository, AppFilter>();

// The filter of this phone. The iPhone's needs the open database, which says whether it should be
// on, so there is one for each database opened. Where there is no filter, its status is
// unavailable.
export function appFilter(repository: FilterRepository): AppFilter {
  const known = screenTimeFilters.get(repository);
  if (known !== undefined) return known;
  const bridge = screenTimeBridge();
  if (bridge === null) return vpnFilter;
  const filter = createScreenTimeFilter({
    bridge,
    repository,
    onChange: filterStatusChanged,
    onProgress: filterStatusChanged,
  });
  screenTimeFilters.set(repository, filter);
  return filter;
}

// The measure of the lists, for the development build only.
export function filterMeasureOn(): boolean {
  return Constants.expoConfig?.extra?.filterMeasure === true;
}
