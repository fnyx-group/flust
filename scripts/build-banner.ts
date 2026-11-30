// Writes the banner at the top of the README (scripts/banner/draw.ts): docs/readme/banner.svg, with
// the moving lights, and docs/readme/banner-still.svg, the same drawing without movement, shown
// when reduced motion is requested. The logo is read from
// assets/brand/flust_logo_pour-fond-sombre.svg. With --check, fails when the committed files
// differ instead of writing them.
//
//   node scripts/build-banner.ts [--check]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { banner } from './banner/draw.ts';

const root = path.join(import.meta.dirname, '..');
const logo = path.join(root, 'assets', 'brand', 'flust_logo_pour-fond-sombre.svg');
const output = path.join(root, 'docs', 'readme');

const { values } = parseArgs({ options: { check: { type: 'boolean', default: false } } });

const drawn = banner(fs.readFileSync(logo, 'utf8'));
const files = { 'banner.svg': drawn.moving, 'banner-still.svg': drawn.still };

if (values.check) {
  const stale = Object.entries(files)
    .filter(([name, text]) => {
      const file = path.join(output, name);
      return !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text;
    })
    .map(([name]) => `docs/readme/${name}`);
  if (stale.length > 0) {
    console.error(`Out of date, run node scripts/build-banner.ts: ${stale.join(', ')}`);
    process.exit(1);
  }
  console.log('The banner is up to date.');
} else {
  fs.mkdirSync(output, { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(output, name), text);
  console.log(`${drawn.arcs} arcs in ${drawn.curves} curves`);
}
