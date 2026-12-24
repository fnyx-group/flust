import { AppState, Platform } from 'react-native';

import { MS_PER_SECOND } from '@/domain/time';

// Once a system screen has closed, its answer takes a moment at most.
export const UNANSWERED_MS = 5 * MS_PER_SECOND;

// Calls back once flust has been in front, with nothing of the system over it, for UNANSWERED_MS
// without a break. A system screen still open holds this back for as long as it stays: the Face ID
// and passcode prompts of iOS make the app inactive, a screen of Android sends it to the
// background, and Android's own prompt leaves it active but takes the focus of its window.
// Returns a function that stops waiting.
export function whenUnanswered(callback: () => void): () => void {
  let active = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
  let focused = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const subscriptions = [
    AppState.addEventListener('change', (state) => {
      active = state === 'active';
      restart();
    }),
  ];
  // iOS has no such events, and its development build reports an error for them.
  if (Platform.OS === 'android') {
    const setFocused = (next: boolean) => () => {
      focused = next;
      restart();
    };
    subscriptions.push(
      AppState.addEventListener('blur', setFocused(false)),
      AppState.addEventListener('focus', setFocused(true)),
    );
  }

  function restart() {
    clearTimeout(timer);
    if (!active || !focused) return;
    timer = setTimeout(() => {
      stop();
      callback();
    }, UNANSWERED_MS);
  }

  function stop() {
    clearTimeout(timer);
    for (const subscription of subscriptions) subscription.remove();
  }

  restart();
  return stop;
}
