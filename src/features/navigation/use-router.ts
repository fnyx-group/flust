import { useNavigation, useRouter as useExpoRouter, type ImperativeRouter } from 'expo-router';

import { ignoreLateTaps } from '@/ui/late-taps';

// How long a screen takes at most to lose the focus once it has asked to leave.
const LEAVES_WITHIN_MS = 500;

// The screens that have asked to leave, for another one or to go back, and are still there.
const leaving = new WeakSet<object>();

type Moves = Pick<ImperativeRouter, 'push' | 'replace' | 'back'>;

// These say whether they did it.
type ScreenRouter = Omit<ImperativeRouter, keyof Moves> & {
  [Move in keyof Moves]: (...to: Parameters<Moves[Move]>) => boolean;
};

type Options = {
  // For the close that follows a save. A tap on back while it ran was refused, but it counts as a
  // way out for a moment more, and must not hold back this one.
  afterSave?: boolean;
};

// The router of every screen. A second tap while a screen opens would open it twice, and two lapse
// screens would log two lapses. A second back would close the screen under this one too. So a screen
// that has already asked to leave, or that is under another one, goes nowhere. Two taps can come
// before React has drawn anything, when the phone is busy: the focus alone does not tell. A tap that
// comes later, on what has opened or on what is uncovered, is dropped by Pressable
// (src/ui/pressable.tsx), and the root stack tells of each of them. It does not hear of the tabs: a
// row of home that opens one says so here.
export function useRouter({ afterSave = false }: Options = {}): ScreenRouter {
  const router = useExpoRouter();
  const navigation = useNavigation();

  function once(leave: () => void): boolean {
    if (!navigation.isFocused() || (leaving.has(navigation) && !afterSave)) return false;
    leaving.add(navigation);
    setTimeout(() => leaving.delete(navigation), LEAVES_WITHIN_MS);
    leave();
    return true;
  }

  return {
    ...router,
    push: (href, options) => once(() => router.push(href, options)),
    replace: (href, options) => once(() => router.replace(href, options)),
    back: () => once(() => router.back()),
    navigate: (href, options) => {
      ignoreLateTaps();
      router.navigate(href, options);
    },
  };
}
