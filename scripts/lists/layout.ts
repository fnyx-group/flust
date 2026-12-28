// What lists/ may hold, and how each file feeds the categories of the compiled filter. See
// lists/README.md and docs/decisions/0039-filter-lists-and-licenses.md.

// Bits of the category byte, read by modules/flust-filter (Categories.kt).
export const Category = {
  adult: 1,
  aiNudify: 2,
  bypass: 8,
  google: 16,
} as const;

export type CategoryName = keyof typeof Category;

export type SourceFile = { name: string; category: CategoryName };

export type Source = { name: string; files: readonly SourceFile[] };

export const SOURCES: readonly Source[] = [
  { name: 'shadowwhisperer', files: [{ name: 'list', category: 'adult' }] },
  { name: 'sinfonietta', files: [{ name: 'list', category: 'adult' }] },
  { name: '4skinskywalker', files: [{ name: 'list', category: 'adult' }] },
  {
    name: 'aegis',
    files: [
      { name: 'ai-adult', category: 'aiNudify' },
      { name: 'vpn', category: 'bypass' },
    ],
  },
];

// flust's own lists. Every entry carries its source and the day it was checked.
export const OWN_LISTS = {
  aiNudify: 'ai-nudify.txt',
  bypass: 'bypass.txt',
  google: 'google-domains.txt',
  exceptions: 'exceptions.txt',
  exceptionsAlone: 'exceptions-alone.txt',
} as const;

// The reviewed candidates of the iPhone filter, in lists/ios/: each name of the AI nudify category
// with its group and Apple's test result (docs/decisions/0057-ios-content-filter.md).
export const IOS_CANDIDATES = 'candidates.txt';

export const SOURCE_METADATA = ['LICENSE', 'PROVENANCE'] as const;

// The public suffix list, against which the build checks what stays blocked. Nothing of it goes into
// the app.
export const PUBLIC_SUFFIXES = 'public-suffixes';

// Public suffixes that stay blocked: the registry keeps each for adult sites, as its name says.
export const ADULT_SUFFIXES: readonly string[] = ['sex.hu', 'sex.pl', 'szex.hu'];

export const ROOT_ENTRIES = ['README.md', 'sources', 'flust', 'ios', PUBLIC_SUFFIXES] as const;

// SPDX identifier, and a sentence its license text always contains.
export const PERMISSIVE_LICENSES: Readonly<Record<string, RegExp>> = {
  MIT: /Permission is hereby granted, free of charge, to any person obtaining a copy/,
  Unlicense: /This is free and unencumbered software released into the public domain/,
  'CC0-1.0': /CC0 1\.0 Universal/,
};

// For the public suffix list alone, which is no source of names: flust's own license.
export const SUFFIX_LICENSES: Readonly<Record<string, RegExp>> = {
  'MPL-2.0': /Mozilla Public License Version 2\.0/,
};

// Copyleft and share-alike terms, which the lists may never carry.
export const COPYLEFT_LICENSE =
  /GNU (Affero |Lesser )?General Public License|Share-?Alike|CC BY-SA/i;

// Lists that must never be committed, compiled or copied: oisd and HaGeZi (GPL-3.0), Bon-Appetit
// (CC BY-SA 4.0), StevenBlack (mixed licenses) and UT1 (too large). Their names in a provenance
// URL or in a comment of any list reveal a copy.
export const EXCLUDED_SOURCES = /\b(oisd|hagezi|bon-?appetit|stevenblack|ut1|ut-capitole)\b/i;
