import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

// modules/flust-filter on iOS (docs/decisions/0057-ios-content-filter.md). It shares its name with
// the Android module and none of its functions, so each side is looked up on its platform only.
type ScreenTimeFilter = {
  // Shows nothing. `authorization` is 'not-determined', 'denied', 'approved' or 'unknown'; `policy`,
  // what Apple's store holds, is 'none', 'current' or 'other'.
  getState(): Promise<unknown>;
  // The system's dialog, only after a tap. Resolves to the authorization that follows.
  requestAuthorization(): Promise<unknown>;
  // Rejects with 'not-applied' when the store does not hold the filter afterwards, once what it held
  // before is back; with 'not-cleared' or 'not-restored' when that failed too; and with
  // 'interrupted' when the filter was turned off meanwhile. A policy may be active after any of
  // them: getState says.
  turnOn(): Promise<void>;
  // Clears Apple's store, whatever the authorization, and shows nothing. Rejects with 'not-cleared'
  // when the store still holds a policy.
  turnOff(): Promise<void>;
};

// What erasing everything does to the filter. On iOS it clears Apple's store. On Android the filter
// stays on, so that erasing is not a way around its delay (docs/decisions/0040-filter-delay.md).
export async function eraseFilter(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await requireNativeModule<ScreenTimeFilter>('FlustFilter').turnOff();
}
