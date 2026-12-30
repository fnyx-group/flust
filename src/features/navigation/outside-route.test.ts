import { toUrgeScreen } from '@/features/navigation/outside-route';

// The key of a screen is its name and its place, such as emergency-1.
const way = (names: readonly string[], over: readonly string[] = []) =>
  toUrgeScreen(
    names.map((name, place) => ({ name, key: `${name}-${place}` })),
    (key) => over.includes(key),
  );

describe('the way to the urge screen', () => {
  it.each([
    ['home', ['(tabs)']],
    ['a note being written', ['(tabs)', 'note']],
    ['the lapse screen that took its place', ['(tabs)', 'lapse']],
    ['no known screen', []],
  ])('opens it over %s', (_, screens) => {
    expect(way(screens)).toEqual({ kind: 'open' });
  });

  it('leaves it when it is in front', () => {
    expect(way(['(tabs)', 'emergency'])).toEqual({ kind: 'stay' });
  });

  it('closes the help over it', () => {
    expect(way(['(tabs)', 'emergency', 'help'])).toEqual({ kind: 'uncover' });
  });

  it.each([[['note']], [['check-in']], [['note', 'help']], [['help', 'check-in']]])(
    'closes nothing that may hold a text: %j',
    (over) => {
      expect(way(['(tabs)', 'emergency', ...over])).toEqual({ kind: 'stay' });
    },
  );

  it.each([[[]], [['help']], [['note']]])(
    'replaces it once its countdown is over, with %j over it',
    (over) => {
      expect(way(['(tabs)', 'emergency', ...over], ['emergency-1'])).toEqual({
        kind: 'replace',
        key: 'emergency-1',
      });
    },
  );

  it.each([[[]], [['check-in']]])('replaces the calm screen, with %j over it', (over) => {
    expect(way(['(tabs)', 'held', ...over])).toEqual({ kind: 'replace', key: 'held-1' });
  });
});
