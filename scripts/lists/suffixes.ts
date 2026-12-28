// The names under which anyone, or any body of a government, registers its own, such as `co.uk` or
// `gob.mx`: a list that blocks one blocks every site under it. Read from lists/public-suffixes, by the
// rules of https://publicsuffix.org/list/, wildcards and exceptions included. The wildcards of its
// private part are left out: they stand for the machines of one company, each given to one customer, such
// as those of `*.compute-1.amazonaws.com`, and a list may well block one.

import { normalizeDomain } from './domains.ts';

export type PublicSuffixes = { readonly has: (name: string) => boolean };

export function readPublicSuffixes(text: string): PublicSuffixes {
  const names = new Set<string>();
  const wildcards = new Set<string>();
  const registrable = new Set<string>();
  let isPrivate = false;
  for (const line of text.split('\n')) {
    if (line.includes('===BEGIN PRIVATE DOMAINS===')) isPrivate = true;
    const rule = line.trim().split(/\s/)[0] ?? '';
    if (rule === '' || rule.startsWith('//')) continue;
    const [set, raw] = rule.startsWith('!')
      ? ([registrable, rule.slice(1)] as const)
      : rule.startsWith('*.')
        ? ([wildcards, rule.slice(2)] as const)
        : ([names, rule] as const);
    if (isPrivate && set === wildcards) continue;
    // A rule of one label, such as `com`, is no name that a list can hold.
    set.add(normalizeDomain(raw) ?? raw);
  }
  return {
    has: (name) =>
      !registrable.has(name) &&
      (names.has(name) || wildcards.has(name.slice(name.indexOf('.') + 1))),
  };
}
