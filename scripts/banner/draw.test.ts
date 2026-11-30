import fs from 'node:fs';
import path from 'node:path';

import { arcs, banner, chains, isEmpty, seeded } from './draw';

const root = path.join(__dirname, '..', '..');
const logo = fs.readFileSync(
  path.join(root, 'assets/brand/flust_logo_pour-fond-sombre.svg'),
  'utf8',
);

describe('seeded', () => {
  it('gives the same numbers for the same seed, between 0 and 1', () => {
    const first = Array.from({ length: 100 }, seeded(2026));
    const again = Array.from({ length: 100 }, seeded(2026));
    const other = Array.from({ length: 100 }, seeded(2027));

    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

describe('banner', () => {
  it('draws the same files on every run', () => {
    expect(banner(logo)).toEqual(banner(logo));
  });

  it('puts every arc in exactly one curve', () => {
    const all = arcs();
    const used = chains(all).flatMap((curve) => curve.arcs);

    expect([...used].sort((a, b) => a - b)).toEqual(all.map((_, index) => index));
  });

  it('leaves the clearing empty', () => {
    const all = arcs();
    // The middle of the chord of an arc lies inside its tile.
    const tiles = all.map(([start, , end]) => [
      Math.floor((start[0] + end[0]) / 2 / 48),
      Math.floor((start[1] + end[1]) / 2 / 48),
    ]);

    expect(tiles.filter(([col, row]) => isEmpty(col!, row!))).toEqual([]);
    // Two arcs for each of the 27 by 9 tiles, but the 9 by 5 of the clearing.
    expect(all).toHaveLength((27 * 9 - 9 * 5) * 2);
  });

  it('holds the shapes of the logo file as they are, with no text and no font', () => {
    const { moving, still } = banner(logo);
    const shapes = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(logo)![1]!;

    for (const file of [moving, still]) {
      expect(file).toContain(shapes);
      expect(file).not.toMatch(/<text|font-family|@font-face/);
    }
  });

  it('moves the lights only in the moving version', () => {
    const { moving, still } = banner(logo);

    expect(moving).toContain('<animate ');
    expect(still).not.toContain('<animate');
    expect(still).toBe(moving.replace(/<animate [^>]*\/>\n/, ''));
  });

  it('matches the committed files', () => {
    const { moving, still } = banner(logo);
    const read = (name: string) => fs.readFileSync(path.join(root, 'docs/readme', name), 'utf8');

    expect(read('banner.svg')).toBe(moving);
    expect(read('banner-still.svg')).toBe(still);
  });
});
