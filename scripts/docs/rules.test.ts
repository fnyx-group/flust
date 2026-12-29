import {
  decisionProblems,
  FORBIDDEN,
  forbiddenCharacters,
  headingAnchors,
  linkProblem,
  markdownLinks,
  type Repository,
} from './rules';

const char = (code: number) => String.fromCodePoint(code);

function repository(files: Record<string, string>): Repository {
  return { files: new Set(Object.keys(files)), read: (file) => files[file] ?? '' };
}

describe('forbiddenCharacters', () => {
  it('reports each forbidden character with its line and code point', () => {
    const text = `First line\nA dash ${char(0x2014)} here, then ${char(0x2026)}\nend${char(0x200b)}`;

    expect(forbiddenCharacters(text)).toEqual([
      { line: 2, message: 'forbidden character U+2014 em dash' },
      { line: 2, message: 'forbidden character U+2026 ellipsis' },
      { line: 3, message: 'forbidden character U+200B zero width space' },
    ]);
  });

  it('finds every character of the list', () => {
    const text = [...FORBIDDEN.keys()].map(char).join('');

    expect(forbiddenCharacters(text)).toHaveLength(FORBIDDEN.size);
  });

  it('allows straight quotes, three dots, accented letters and emoji-free French spacing', () => {
    expect(
      forbiddenCharacters(`"Qu'est-ce qui t'a fait du bien ?" Demain, je... ${char(0xa0)}été`),
    ).toEqual([]);
  });
});

describe('headingAnchors', () => {
  it('makes the anchors GitHub makes', () => {
    const markdown = [
      '# Release',
      '## Native builds by hand',
      '### `pnpm test`, with coverage',
      '## Résumé et étapes',
      '## [Link](other.md) text ##',
      '## Release',
    ].join('\n');

    expect([...headingAnchors(markdown)]).toEqual([
      'release',
      'native-builds-by-hand',
      'pnpm-test-with-coverage',
      'résumé-et-étapes',
      'link-text',
      'release-1',
    ]);
  });

  it('ignores lines in fenced code', () => {
    expect([...headingAnchors('```sh\n# not a heading\n```\n## Real')]).toEqual(['real']);
  });
});

describe('markdownLinks', () => {
  it('finds inline links and images, with the line their target is on', () => {
    const markdown =
      'See [the\nrelease](release.md#upload-key "Upload").\n\n![Screen](screens/one.png)';

    expect(markdownLinks(markdown)).toEqual([
      { line: 2, target: 'release.md#upload-key' },
      { line: 4, target: 'screens/one.png' },
    ]);
  });

  it('skips code spans and fenced code', () => {
    const markdown = 'Run `[a](missing.md)`.\n\n```md\n[b](missing.md)\n```\n[c](found.md)';

    expect(markdownLinks(markdown)).toEqual([{ line: 6, target: 'found.md' }]);
  });
});

describe('linkProblem', () => {
  const files = repository({
    'README.md': '# flust\n## Commands',
    'docs/README.md': '# Docs',
    'docs/development/release.md': '# Release\n## Upload key',
    'docs/design/screens/one.png': '',
    'lists/flust/bypass.txt': '',
    'src/features/journal/labels.ts': '',
  });

  it('accepts a link to a tracked file, folder or heading', () => {
    expect(linkProblem('docs/README.md', 'development/release.md#upload-key', files)).toBeNull();
    expect(linkProblem('docs/development/release.md', '#upload-key', files)).toBeNull();
    expect(linkProblem('docs/README.md', '../lists/flust/', files)).toBeNull();
    expect(linkProblem('docs/README.md', 'design/screens/one.png', files)).toBeNull();
    expect(linkProblem('docs/README.md', '/README.md#commands', files)).toBeNull();
    expect(
      linkProblem('docs/README.md', '../src/features/journal/labels.ts#L10', files),
    ).toBeNull();
  });

  it('skips links to other sites and apps', () => {
    expect(linkProblem('README.md', 'https://example.org/missing', files)).toBeNull();
    expect(linkProblem('README.md', 'mailto:someone@example.org', files)).toBeNull();
  });

  it('reports a missing file, a missing heading and a path out of the repository', () => {
    expect(linkProblem('docs/README.md', 'development/setup.md', files)).toBe(
      'link to development/setup.md: docs/development/setup.md is not in the repository',
    );
    expect(linkProblem('docs/README.md', 'development/release.md#signing', files)).toBe(
      'link to development/release.md#signing: docs/development/release.md has no heading #signing',
    );
    expect(linkProblem('README.md', '#missing', files)).toBe(
      'link to #missing: README.md has no heading #missing',
    );
    expect(linkProblem('README.md', '../website/README.md', files)).toBe(
      'link to ../website/README.md: ../website/README.md is not in the repository',
    );
  });

  it('reads an escaped path', () => {
    const spaced = repository({ 'docs/a b.md': '# A' });

    expect(linkProblem('docs/README.md', 'a%20b.md#a', spaced)).toBeNull();
    expect(linkProblem('docs/README.md', '%E0%A4%A', spaced)).toBe(
      'link to %E0%A4%A: not a valid path',
    );
  });
});

describe('decisionProblems', () => {
  const one = 'docs/decisions/0001-local-first.md';
  const two = 'docs/decisions/0002-expo-pnpm.md';
  const index = '- [One](decisions/0001-local-first.md)\n- [Two](decisions/0002-expo-pnpm.md)';

  it('accepts decisions that are all in the index, each with its number', () => {
    expect(decisionProblems([two, one, 'docs/README.md', 'src/0001-a.md'], index)).toEqual([]);
  });

  it('reports a decision that is missing from the index', () => {
    const third = 'docs/decisions/0003-license.md';

    expect(decisionProblems([one, two, third], index)).toEqual([`${third}: not in docs/README.md`]);
  });

  it('reports two decisions with the same number', () => {
    const same = 'docs/decisions/0002-other.md';

    expect(
      decisionProblems([one, two, same], `${index}\n[Other](decisions/0002-other.md)`),
    ).toEqual([`${same}: ${two} has the same number`]);
  });
});
