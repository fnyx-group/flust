import fs from 'node:fs';
import path from 'node:path';

import { checkLists } from './check.ts';
import { normalizeDomain, ownLine, sourceLineName, withParents } from './domains.ts';
import {
  ADULT_SUFFIXES,
  Category,
  OWN_LISTS,
  PUBLIC_SUFFIXES,
  SOURCES,
  type CategoryName,
} from './layout.ts';
import { readPublicSuffixes } from './suffixes.ts';

const BLOCKING = Category.adult | Category.aiNudify | Category.bypass;

export type SourceStats = {
  file: string;
  category: CategoryName;
  entries: number;
  invalid: number;
};

export type ListStats = {
  sources: SourceStats[];
  // Adult domains that only this source lists, before exceptions.
  onlyIn: Record<string, number>;
  categories: Record<CategoryName, number>;
  removedByExceptions: number;
  total: number;
};

// For each name of the AI nudify category, the files that bring it, such as `aegis/ai-adult` or
// `flust/ai-nudify.txt`. Exceptions are not removed here: entries says what stays.
export type AiNudifyOrigins = Map<string, string[]>;

export type BuiltLists = {
  entries: Map<string, number>;
  aiNudifyOrigins: AiNudifyOrigins;
  stats: ListStats;
};

function readNames(file: string, nameOf: (line: string) => string | null) {
  const names = new Set<string>();
  let invalid = 0;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const raw = nameOf(line);
    if (raw === null) continue;
    const name = normalizeDomain(raw);
    if (name === null) invalid += 1;
    else names.add(name);
  }
  return { names, invalid };
}

function ownNames(root: string, file: string): Set<string> {
  return readNames(path.join(root, 'flust', file), (line) => {
    const entry = ownLine(line);
    return entry === null || entry === 'invalid' ? null : entry.name;
  }).names;
}

function add(entries: Map<string, number>, names: Iterable<string>, bits: number) {
  for (const name of names) entries.set(name, (entries.get(name) ?? 0) | bits);
}

function addOrigin(origins: AiNudifyOrigins, names: Iterable<string>, file: string) {
  for (const name of names) origins.set(name, [...(origins.get(name) ?? []), file]);
}

function countOnlyIn(adultSources: Map<string, Set<string>>): Record<string, number> {
  const seen = new Map<string, number>();
  for (const names of adultSources.values()) {
    for (const name of names) seen.set(name, (seen.get(name) ?? 0) + 1);
  }
  return Object.fromEntries(
    [...adultSources].map(([source, names]) => [
      source,
      [...names].filter((name) => seen.get(name) === 1).length,
    ]),
  );
}

// Reads, normalizes and merges every list, after checking the layout and the licenses. An exception
// removes a domain and every name under it from the blocking categories, or the domain alone. Fails on
// an exception that a blocked parent would cancel, and on a public suffix that stays blocked, which
// would block every site under it.
export function buildLists(root: string): BuiltLists {
  const problems = checkLists(root);
  if (problems.length > 0) throw new Error(`The lists cannot be built:\n${problems.join('\n')}`);

  const entries = new Map<string, number>();
  const sources: SourceStats[] = [];
  const adultSources = new Map<string, Set<string>>();
  const aiNudifyOrigins: AiNudifyOrigins = new Map();
  for (const source of SOURCES) {
    for (const file of source.files) {
      const { names, invalid } = readNames(
        path.join(root, 'sources', source.name, file.name),
        sourceLineName,
      );
      add(entries, names, Category[file.category]);
      sources.push({
        file: `${source.name}/${file.name}`,
        category: file.category,
        entries: names.size,
        invalid,
      });
      if (file.category === 'adult') adultSources.set(source.name, names);
      if (file.category === 'aiNudify') {
        addOrigin(aiNudifyOrigins, names, `${source.name}/${file.name}`);
      }
    }
  }

  const ownAiNudify = ownNames(root, OWN_LISTS.aiNudify);
  add(entries, ownAiNudify, Category.aiNudify);
  addOrigin(aiNudifyOrigins, ownAiNudify, `flust/${OWN_LISTS.aiNudify}`);
  add(entries, ownNames(root, OWN_LISTS.bypass), Category.bypass);
  add(entries, ownNames(root, OWN_LISTS.google), Category.google);

  const exceptions = ownNames(root, OWN_LISTS.exceptions);
  const alone = ownNames(root, OWN_LISTS.exceptionsAlone);
  let removedByExceptions = 0;
  for (const [name, bits] of entries) {
    if (!alone.has(name) && !withParents(name).some((parent) => exceptions.has(parent))) continue;
    const kept = bits & ~BLOCKING;
    if ((bits & BLOCKING) !== 0) removedByExceptions += 1;
    if (kept === 0) entries.delete(name);
    else entries.set(name, kept);
  }

  // The filter also matches a name's parents (Blocklist.kt): an exception under a parent that
  // stays blocked would unblock nothing.
  const shadowed = [...exceptions, ...alone].filter((exception) =>
    withParents(exception)
      .slice(1)
      .some((parent) => ((entries.get(parent) ?? 0) & BLOCKING) !== 0),
  );
  if (shadowed.length > 0) {
    throw new Error(`Exceptions under a name that stays blocked: ${shadowed.join(', ')}`);
  }

  const suffixes = readPublicSuffixes(
    fs.readFileSync(path.join(root, PUBLIC_SUFFIXES, 'list'), 'utf8'),
  );
  const blockedSuffixes = [...entries]
    .filter(([name, bits]) => (bits & BLOCKING) !== 0 && suffixes.has(name))
    .map(([name]) => name)
    .filter((name) => !ADULT_SUFFIXES.includes(name));
  if (blockedSuffixes.length > 0) {
    throw new Error(`Public suffixes that stay blocked: ${blockedSuffixes.join(', ')}`);
  }
  // It would also open the adult names that other people have under it.
  const wholeSuffixes = [...exceptions].filter(suffixes.has);
  if (wholeSuffixes.length > 0) {
    throw new Error(
      `Public suffixes that belong in ${OWN_LISTS.exceptionsAlone}: ${wholeSuffixes.join(', ')}`,
    );
  }

  const categories = Object.fromEntries(
    Object.entries(Category).map(([name, bit]) => [
      name,
      [...entries.values()].filter((bits) => (bits & bit) !== 0).length,
    ]),
  ) as Record<CategoryName, number>;

  return {
    entries,
    aiNudifyOrigins,
    stats: {
      sources,
      onlyIn: countOnlyIn(adultSources),
      categories,
      removedByExceptions,
      total: entries.size,
    },
  };
}
