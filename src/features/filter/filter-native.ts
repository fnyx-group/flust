import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { createFilterBridge, type NativeFilter } from '@/features/filter/filter-bridge';
import { filterNotificationWords } from '@/features/filter/labels';
import { i18n } from '@/lib/i18n';

// The Android filter of modules/flust-filter. Null elsewhere, which the bridge reads as unavailable:
// the module of the same name on iOS has other functions, and its screens come later in lot 3
// (docs/product/content-filter.md, Delivery).
export const filterBridge = createFilterBridge(
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeFilter>('FlustFilter') : null,
  () => filterNotificationWords(i18n.t),
);

// The filter is offered where its VPN service is declared.
export function filterOffered(): boolean {
  return filterBridge.status().available;
}

// The measure of the lists, for the development build only.
export function filterMeasureOn(): boolean {
  return Constants.expoConfig?.extra?.filterMeasure === true;
}
