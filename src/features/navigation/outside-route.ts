import type { NotificationRoute } from '@/features/reminders/notification-route';

export const URGE_ROUTE = '/emergency';

// The only screens that something outside flust can open: a notification, or the action of the icon.
export type OutsideRoute = NotificationRoute | typeof URGE_ROUTE;

const URGE_SCREEN = 'emergency';
const CALM_SCREEN = 'held';
const HELP_SCREEN = 'help';

export type OpenScreen = { readonly key: string; readonly name: string };

type UrgeWay =
  | { readonly kind: 'open' | 'uncover' | 'stay' }
  | { readonly kind: 'replace'; readonly key: string };

// What brings the urge screen to the front, from the open screens, the one in front last. While its
// countdown runs, an urge screen is never opened twice: it would record a second visit. The help over
// it closes. Anything else over it, such as the note it offers to write, may hold a text not saved
// yet: it stays, and the urge screen is under it, with the help in between when the trusted person was
// opened from there.
//
// Once its countdown is over, it was for another urge: a new one takes its place, over the rest. So it
// is for the calm screen after "I held on", which would otherwise wait under the new one.
export function toUrgeScreen(
  screens: readonly OpenScreen[],
  isOver: (key: string) => boolean,
): UrgeWay {
  const names = screens.map(({ name }) => name);
  const index = Math.max(names.lastIndexOf(URGE_SCREEN), names.lastIndexOf(CALM_SCREEN));
  const urge = screens[index];
  if (urge === undefined) return { kind: 'open' };
  if (urge.name === CALM_SCREEN || isOver(urge.key)) return { kind: 'replace', key: urge.key };
  const over = screens.slice(index + 1);
  const helpOnly = over.length > 0 && over.every(({ name }) => name === HELP_SCREEN);
  return { kind: helpOnly ? 'uncover' : 'stay' };
}
