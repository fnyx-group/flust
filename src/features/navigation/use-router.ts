import { useNavigation, useRouter as useExpoRouter, type ImperativeRouter } from 'expo-router';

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
// before React has drawn anything, when the phone is busy: the focus alone does not tell.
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
  };
}
