import type { AppFilter } from '@/features/filter/app-filter';
import { appFilter } from '@/features/filter/filter-native';
import { useStorage } from '@/features/storage/storage-context';

export function useAppFilter(): AppFilter {
  return appFilter(useStorage().filter);
}
