import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import {
  createScreenTimeBridge,
  type NativeScreenTime,
  type ScreenTimeBridge,
} from '@/data/screen-time-bridge';

// One bridge for the module, since it makes the calls wait for one another.
const bridges = new WeakMap<NativeScreenTime, ScreenTimeBridge>();

// The iPhone filter, or null elsewhere and in a build without it. It shares its name with the
// Android module and none of its functions, so each side is looked up on its platform only.
export function screenTimeBridge(): ScreenTimeBridge | null {
  if (Platform.OS !== 'ios') return null;
  const native = requireOptionalNativeModule<NativeScreenTime>('FlustFilter');
  if (native === null) return null;
  const bridge = bridges.get(native) ?? createScreenTimeBridge(native);
  bridges.set(native, bridge);
  return bridge;
}

// What erasing everything does to the filter. On iOS it clears Apple's store. On Android the filter
// stays on, so that erasing is not a way around its delay (docs/decisions/0040-filter-delay.md).
export async function eraseFilter(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const cleared = await screenTimeBridge()?.turnOff();
  if (cleared?.ok !== true) throw new Error('The Screen Time filter could not be cleared.');
}
