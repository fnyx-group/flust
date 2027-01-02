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

// What erasing everything does to the filter. On iOS it clears Apple's store, and those of the
// blocked apps and of the kept apps: each is tried whatever comes of the others. On Android the
// filter stays on, so that erasing is not a way around its delay
// (docs/decisions/0040-filter-delay.md).
export async function eraseFilter(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const bridge = screenTimeBridge();
  const cleared = await Promise.all([
    bridge?.turnOff(),
    bridge?.blocks.clear(),
    bridge?.keptApps.turnOff(),
  ]);
  if (cleared.some((store) => store?.ok !== true)) {
    throw new Error('What Screen Time holds for flust could not be cleared.');
  }
}

// Closes the picker of the apps to block, if it is open: it would show over the lock screen, with
// what the person chose. Never rejects, since the lock does not wait for it.
export async function closeAppPicker(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await requireOptionalNativeModule<NativeScreenTime>('FlustFilter')?.closePicker();
  } catch {
    // Nothing is open.
  }
}
