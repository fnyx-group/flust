import { AppState, Platform, Share } from 'react-native';

import { flustPrivacy } from '@/features/shared/flust-privacy';

// The share sheet is the only way the report leaves flust, and only when the person picks a
// destination. Plain text, so nothing is written to a shared file first. It lasts until the sheet has
// closed, so that the lock counts the time away as spent in a system screen that flust opened. On
// Android, React Native answers as soon as it has asked for the sheet, with flust still in front: the
// return to flust is what tells.
export async function shareReport(text: string): Promise<boolean> {
  const back = Platform.OS === 'android' ? nextReturn() : null;
  try {
    await Share.share({ message: text });
  } catch {
    back?.stop();
    return false;
  }
  await back?.done;
  return true;
}

function nextReturn(): { readonly done: Promise<void>; stop(): void } {
  let stop = () => undefined as void;
  const done = new Promise<void>((resolve) => {
    let away = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      if (state !== 'active' || !away) return;
      subscription.remove();
      resolve();
    });
    stop = () => subscription.remove();
  });
  return { done, stop };
}

// On iOS the sheet shows inside flust, over its lock screen, where it could still send the report: the
// lock closes it. On Android it is a screen of the system, over flust. Never rejects, since the lock
// does not wait for it.
export async function closeShareSheet(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await flustPrivacy?.closeShareSheet?.();
  } catch {
    // Nothing more can be done from here.
  }
}
