import { flustPrivacy } from '@/features/shared/flust-privacy';

type IconActionNative = Pick<
  NonNullable<typeof flustPrivacy>,
  'setIconAction' | 'clearIconAction' | 'takeIconTap' | 'addListener'
> | null;

// The action that a long press on flust's icon offers, in modules/flust-privacy. The icon itself
// always opens flust, so a phone that refuses the action, or has none, is not a failure to show
// (docs/decisions/0073-urge-from-the-icon.md).
export function createIconAction(native: IconActionNative) {
  return {
    async show(label: string): Promise<void> {
      await native?.setIconAction?.(label).catch(() => undefined);
    },
    async hide(): Promise<void> {
      await native?.clearIconAction?.().catch(() => undefined);
    },
    // When the action was tapped, on the clock of flustPrivacy.elapsedMs. Null when it was not since
    // this was last asked.
    async takeTap(): Promise<number | null> {
      const tappedAt = await native?.takeIconTap?.().catch(() => null);
      return typeof tappedAt === 'number' ? tappedAt : null;
    },
    // Tells of a tap that brings flust back. One that starts it waits for takeTap.
    onTap(listener: () => void): () => void {
      const subscription = native?.addListener?.('onIconTap', listener);
      return () => subscription?.remove();
    },
  };
}

export const iconAction = createIconAction(flustPrivacy);
