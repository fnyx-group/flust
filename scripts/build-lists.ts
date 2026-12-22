// Compiles lists/ into the file the Android filter reads, and writes the names of the iPhone
// filter. Run by the filter module's Gradle build for Android, or by hand:
// node scripts/build-lists.ts [--lists <folder>] [--out <file>] [--ios <file>]
// --ios writes modules/flust-filter/ios/FilterDomains.swift, which is committed.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { buildLists } from './lists/build.ts';
import { compile } from './lists/compile.ts';
import { iosDomains, iosDomainsSwift } from './lists/ios.ts';

const { values } = parseArgs({
  options: {
    lists: { type: 'string', default: path.join(import.meta.dirname, '..', 'lists') },
    out: { type: 'string' },
    ios: { type: 'string' },
  },
});

if (values.out === undefined && values.ios === undefined) {
  console.error(
    'Usage: node scripts/build-lists.ts [--lists <folder>] [--out <file>] [--ios <file>]',
  );
  process.exit(2);
}

function write(file: string, content: string | Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

try {
  if (values.out !== undefined) {
    const { entries, stats } = buildLists(values.lists);
    const compiled = compile(entries);
    write(values.out, compiled);
    for (const source of stats.sources) {
      console.log(
        `${source.file}: ${source.entries} domains (${source.category}), ${source.invalid} invalid`,
      );
    }
    for (const [source, count] of Object.entries(stats.onlyIn)) {
      console.log(`only in ${source}: ${count}`);
    }
    for (const [category, count] of Object.entries(stats.categories)) {
      console.log(`category ${category}: ${count}`);
    }
    console.log(`removed by exceptions: ${stats.removedByExceptions}`);
    console.log(`${stats.total} domains, ${compiled.length} bytes, written to ${values.out}`);
  }
  if (values.ios !== undefined) {
    const { names, candidates } = iosDomains(values.lists);
    write(values.ios, iosDomainsSwift(names));
    const left = candidates.filter((candidate) => !names.includes(candidate.name));
    console.log(`${names.length} iPhone domains of ${candidates.length} candidates`);
    console.log(`left out: ${left.map((candidate) => candidate.name).join(', ') || 'none'}`);
    console.log(`written to ${values.ios}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
