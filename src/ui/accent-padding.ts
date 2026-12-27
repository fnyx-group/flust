import { accentRoom } from '@/ui/theme';

// The room of a text that has a part in the italic accent, at its size, taken back by its margins on
// the sides. Android cuts a text at its own edges by default, and the italic goes past them.
export function accentPadding(size: number) {
  return {
    overflow: 'visible',
    paddingTop: size * accentRoom.top,
    paddingBottom: size * accentRoom.bottom,
    paddingLeft: size * accentRoom.left,
    marginLeft: -size * accentRoom.left,
    paddingRight: size * accentRoom.right,
    marginRight: -size * accentRoom.right,
  } as const;
}
