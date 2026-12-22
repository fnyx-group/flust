// The names the iPhone filter adds to Apple's adult filter, chosen from lists/ by the rule of
// docs/decisions/0057-ios-content-filter.md: the candidates are the AI nudify category of the
// build, lists/ios/candidates.txt records the group and Apple's test result of each, and the
// selection keeps at most 45. See lists/README.md.
import fs from 'node:fs';
import path from 'node:path';

import { buildLists } from './build.ts';
import { normalizeDomain, withParents } from './domains.ts';
import { Category, IOS_CANDIDATES } from './layout.ts';

// Where the build writes the names, in the FlustFilter pod, relative to the repository.
export const IOS_DOMAINS_FILE = 'modules/flust-filter/ios/FilterDomains.swift';

// Apple documents 50 domains, and a developer saw blocking stop without any error above 49.
export const IOS_DOMAIN_LIMIT = 45;

// 1 removes the clothes of a person in a picture, 2 puts a person's face into other pictures or
// videos, 3 makes sexual pictures or videos of invented people, 4 offers sexual AI chat, 5 anything
// else. The most harmful to others first.
export type Group = 1 | 2 | 3 | 4 | 5;

// What a test on a real iPhone saw: Apple's filter blocked it by itself, or let it through.
export type AppleResult = 'untested' | 'blocked' | 'allowed';

export type AppleTest = { result: AppleResult; ios: string | null };

export type Candidate = {
  name: string;
  group: Group;
  // The files that bring the name into the AI nudify category, such as `aegis/ai-adult`.
  sources: string[];
  classified: string;
  apple: AppleTest;
};

export type Classification = {
  // Whether blocking a name also blocked its subdomains.
  subdomains: AppleTest;
  candidates: Candidate[];
  // Every name with a line, readable or not.
  names: Set<string>;
  problems: string[];
};

// What a site of the test set is there for: an adult or AI nudify site that should be blocked, or
// one of the most visited sites, there to catch false positives, which must never be blocked.
export type TestSiteCategory = 'adult' | 'aiNudify' | 'popular';

// A site of the test set, in the set's order, with what Apple's filter did with it.
export type TestSite = { name: string; category: TestSiteCategory; apple: AppleResult };

const FILLING: ReadonlySet<TestSiteCategory> = new Set(['adult', 'aiNudify']);

const RESULTS: readonly string[] = ['untested', 'blocked', 'allowed'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const IOS_VERSION = /^\d+(\.\d+){0,2}$/;

function appleTest(result: string, ios: string): AppleTest | string {
  if (!RESULTS.includes(result)) return `"${result}" is not untested, blocked or allowed`;
  if (result === 'untested') {
    return ios === '-' ? { result, ios: null } : 'an untested name has "-" as its iOS version';
  }
  if (!IOS_VERSION.test(ios)) return `"${ios}" is not the iOS version of the test`;
  return { result: result as AppleResult, ios };
}

// Reads lists/ios/candidates.txt. A line is either
//   subdomains <result> <ios>
// or
//   <name> <group> <sources> <classified> <result> <ios>  # what the group rests on
// with `-` as the iOS version of an untested name.
export function parseCandidates(text: string): Classification {
  const candidates: Candidate[] = [];
  const problems: string[] = [];
  let subdomains: AppleTest | null = null;
  let subdomainsSeen = false;
  const seen = new Set<string>();
  text.split('\n').forEach((line, index) => {
    const fields = line.replace(/#.*/, '').trim().split(/\s+/);
    const [name = '', group = '', sources = '', classified = '', result = '', ios = ''] = fields;
    if (name === '') return;
    const at = `ios/${IOS_CANDIDATES}:${index + 1}`;
    if (name === 'subdomains') {
      if (subdomainsSeen) {
        problems.push(`${at}: a second "subdomains" line`);
        return;
      }
      subdomainsSeen = true;
      const test =
        fields.length === 3 ? appleTest(group, sources) : 'expected "subdomains <result> <ios>"';
      if (typeof test === 'string') problems.push(`${at}: ${test}`);
      else subdomains = test;
      return;
    }
    if (normalizeDomain(name) !== name) {
      problems.push(`${at}: ${name} is not a lowercase ASCII domain`);
      return;
    }
    if (seen.has(name)) problems.push(`${at}: ${name} is listed twice`);
    seen.add(name);
    if (!/^[1-5]$/.test(group)) {
      problems.push(`${at}: ${name} has no group, expected 1 to 5`);
      return;
    }
    if (fields.length !== 6) {
      problems.push(`${at}: expected "name group sources classified result ios"`);
      return;
    }
    if (!DATE.test(classified)) {
      problems.push(`${at}: ${name} has no day of classification`);
      return;
    }
    const test = appleTest(result, ios);
    if (typeof test === 'string') {
      problems.push(`${at}: ${test}`);
      return;
    }
    candidates.push({
      name,
      group: Number(group) as Group,
      sources: sources.split(','),
      classified,
      apple: test,
    });
  });
  if (!subdomainsSeen) problems.push(`ios/${IOS_CANDIDATES}: no "subdomains" line`);
  return {
    subdomains: subdomains ?? { result: 'untested', ios: null },
    candidates,
    names: seen,
    problems,
  };
}

function compareAscii(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

type SortKey = { group: number; name: string };

function compareKeys(a: SortKey, b: SortKey): number {
  return a.group - b.group || compareAscii(a.name, b.name);
}

// Rules 2 to 5 of 0057. A candidate that Apple's filter blocks by itself is left out; one without a
// test result stays in. Once a test shows that blocking a name blocks its subdomains, a candidate
// under another candidate that stays in is left out, and the parent takes its place: it sorts at
// the first place, by group then by name, of its own and of the subdomains it covers, so that
// leaving the subdomain out never loses both. The rest is sorted by group, then by name as ASCII,
// and the first ones are kept. Free places go to the adult and AI nudify sites of the test set
// that Apple's filter lets through, in the order of that set. Its popular sites never fill a
// place, whatever Apple does with them.
export function selectIosDomains(
  candidates: readonly Candidate[],
  subdomains: AppleResult,
  testSet: readonly TestSite[] = [],
  limit: number = IOS_DOMAIN_LIMIT,
): string[] {
  const open = candidates.filter((candidate) => candidate.apple.result !== 'blocked');
  // The place each name sorts at: its own group and name, or those of a subdomain it covers.
  const keys = new Map<string, SortKey>(open.map(({ name, group }) => [name, { group, name }]));
  let kept = open;
  if (subdomains === 'blocked') {
    const openParents = (name: string) =>
      withParents(name)
        .slice(1)
        .filter((parent) => keys.has(parent));
    for (const { name, group } of open) {
      for (const parent of openParents(name)) {
        const key = keys.get(parent);
        if (key !== undefined && compareKeys({ group, name }, key) < 0) {
          keys.set(parent, { group, name });
        }
      }
    }
    kept = open.filter((candidate) => openParents(candidate.name).length === 0);
  }
  const keyOf = ({ name, group }: Candidate) => keys.get(name) ?? { group, name };
  const chosen = [...kept]
    .sort((a, b) => compareKeys(keyOf(a), keyOf(b)) || compareAscii(a.name, b.name))
    .slice(0, limit)
    .map((candidate) => candidate.name);
  const taken = new Set([...candidates.map((candidate) => candidate.name), ...chosen]);
  for (const site of testSet) {
    if (chosen.length >= limit) break;
    if (!FILLING.has(site.category) || site.apple !== 'allowed' || taken.has(site.name)) continue;
    chosen.push(site.name);
    taken.add(site.name);
  }
  return chosen;
}

export type IosDomains = {
  names: string[];
  candidates: Candidate[];
  // The folders of lists/sources that the chosen names come from, whose licenses the iPhone shows.
  sources: string[];
};

// Builds the lists, checks lists/ios/candidates.txt against the AI nudify category and selects
// the names. Fails on a candidate without a line or without a group, on a line that is no longer a
// candidate, and on sources that are not the files bringing the name. There is no test set file
// yet, so the build fills no free place.
export function iosDomains(root: string, testSet: readonly TestSite[] = []): IosDomains {
  const { entries, aiNudifyOrigins } = buildLists(root);
  const file = path.join(root, 'ios', IOS_CANDIDATES);
  if (!fs.existsSync(file)) throw new Error(`lists/ios/${IOS_CANDIDATES} is missing`);
  const {
    subdomains,
    candidates,
    names: lines,
    problems,
  } = parseCandidates(fs.readFileSync(file, 'utf8'));

  const expected = [...entries]
    .filter(([, bits]) => (bits & Category.aiNudify) !== 0)
    .map(([name]) => name)
    .sort(compareAscii);
  const listed = new Map(candidates.map((candidate) => [candidate.name, candidate]));
  const expectedSet = new Set(expected);
  for (const name of expected) {
    const candidate = listed.get(name);
    const origins = (aiNudifyOrigins.get(name) ?? []).join(',');
    if (!lines.has(name)) {
      problems.push(`${name}: a candidate with no line in lists/ios/${IOS_CANDIDATES}`);
    } else if (candidate !== undefined && candidate.sources.join(',') !== origins) {
      problems.push(`${name}: its sources are ${origins}, not ${candidate.sources.join(',')}`);
    }
  }
  for (const name of lines) {
    if (!expectedSet.has(name)) problems.push(`${name}: no longer a candidate, remove its line`);
  }
  if (problems.length > 0) {
    throw new Error(`The iPhone domains cannot be chosen:\n${problems.join('\n')}`);
  }

  const names = selectIosDomains(candidates, subdomains.result, testSet);
  const chosen = new Set(names);
  const sources = [
    ...new Set(
      candidates
        .filter((candidate) => chosen.has(candidate.name))
        .flatMap((candidate) => candidate.sources)
        .map((source) => source.split('/')[0] ?? '')
        .filter((folder) => folder !== 'flust'),
    ),
  ].sort(compareAscii);
  return { names, candidates, sources };
}

// The Swift file of the FlustFilter pod that holds the names: compiled into the iPhone app alone,
// with nothing to load or parse at run time. Fails on more than 45 names.
export function iosDomainsSwift(names: readonly string[]): string {
  if (names.length > IOS_DOMAIN_LIMIT) {
    throw new Error(`${names.length} iPhone domains, more than ${IOS_DOMAIN_LIMIT}`);
  }
  const invalid = names.filter((name) => normalizeDomain(name) !== name);
  if (invalid.length > 0) throw new Error(`Not lowercase ASCII domains: ${invalid.join(', ')}`);
  return [
    "// The names the iPhone filter adds to Apple's adult filter, at most 45, chosen from lists/ by",
    '// the rule of docs/decisions/0057-ios-content-filter.md. Written by the build step, and a test',
    '// fails when it differs from the lists:',
    `//   node scripts/build-lists.ts --ios ${IOS_DOMAINS_FILE}`,
    'enum FilterDomains {',
    '  static let names: [String] = [',
    ...names.map((name) => `    "${name}",`),
    '  ]',
    '}',
    '',
  ].join('\n');
}
