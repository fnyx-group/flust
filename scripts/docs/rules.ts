import path from 'node:path';

// The characters the website's README forbids, by code point, so that this file does not hold
// them: typographic dashes, quotes, dots, arrows and signs, and the invisible ones.
export const FORBIDDEN: ReadonlyMap<number, string> = new Map([
  [0x2014, 'em dash'],
  [0x2013, 'en dash'],
  [0x00b7, 'middle dot'],
  [0x2022, 'bullet'],
  [0x2192, 'right arrow'],
  [0x2190, 'left arrow'],
  [0x00ab, 'left angle quote'],
  [0x00bb, 'right angle quote'],
  [0x201c, 'left double quote'],
  [0x201d, 'right double quote'],
  [0x2018, 'left single quote'],
  [0x2019, 'right single quote'],
  [0x2026, 'ellipsis'],
  [0x2713, 'check mark'],
  [0x00d7, 'multiplication sign'],
  [0x2248, 'almost equal sign'],
  [0x200b, 'zero width space'],
  [0x200c, 'zero width non-joiner'],
  [0x200d, 'zero width joiner'],
  [0x2060, 'word joiner'],
  [0xfeff, 'zero width no-break space'],
]);

// Folders whose files come from elsewhere and are kept as published, and the notices generated
// from the license texts, which copy them.
export const UNSCANNED = [
  'lists/sources/',
  'lists/public-suffixes/',
  'licenses/',
  'src/features/settings/third-party-licenses.android.json',
  'src/features/settings/third-party-licenses.ios.json',
];

export type Problem = { readonly line: number; readonly message: string };

export function forbiddenCharacters(text: string): Problem[] {
  const problems: Problem[] = [];
  text.split('\n').forEach((content, index) => {
    for (const char of content) {
      const code = char.codePointAt(0) ?? 0;
      const name = FORBIDDEN.get(code);
      if (name !== undefined) {
        const hex = code.toString(16).toUpperCase().padStart(4, '0');
        problems.push({ line: index + 1, message: `forbidden character U+${hex} ${name}` });
      }
    }
  });
  return problems;
}

// Code is blanked rather than removed, so that offsets, and so line numbers, stay the same.
const blank = (code: string) => code.replace(/[^\n]/g, ' ');

function withoutFences(markdown: string): string {
  return markdown.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[^\n]*$/gm, blank);
}

function withoutCode(markdown: string): string {
  return withoutFences(markdown).replace(/`[^`\n]+`/g, blank);
}

// The anchors GitHub gives the headings of a Markdown file, as github-slugger makes them.
export function headingAnchors(markdown: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  for (const [, heading] of withoutFences(markdown).matchAll(
    /^ {0,3}#{1,6}[ \t]+(.*?)[ \t#]*$/gm,
  )) {
    const text = (heading ?? '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*`]/g, '')
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
      .replace(/ /g, '-');
    const count = seen.get(text) ?? 0;
    anchors.add(count === 0 ? text : `${text}-${count}`);
    seen.set(text, count + 1);
  }
  return anchors;
}

export type Link = { readonly line: number; readonly target: string };

// Inline links and images, outside code. Their text may run over several lines.
export function markdownLinks(markdown: string): Link[] {
  const text = withoutCode(markdown);
  const links: Link[] = [];
  for (const match of text.matchAll(/!?\[[^\]]*\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    const target = match[1];
    if (target === undefined) continue;
    const offset = (match.index ?? 0) + match[0].indexOf(`(`);
    links.push({ line: text.slice(0, offset).split('\n').length, target });
  }
  return links;
}

const DECISIONS = 'docs/decisions/';

// The decisions that share their number with another one, or that the index does not link to.
export function decisionProblems(files: Iterable<string>, index: string): string[] {
  const linked = new Set(markdownLinks(index).map(({ target }) => target));
  const byNumber = new Map<string, string>();
  const problems: string[] = [];
  for (const file of [...files].sort()) {
    const number = /^docs\/decisions\/(\d{4})-[^/]+\.md$/.exec(file)?.[1];
    if (number === undefined) continue;
    const other = byNumber.get(number);
    if (other !== undefined) problems.push(`${file}: ${other} has the same number`);
    byNumber.set(number, file);
    if (!linked.has(`decisions/${file.slice(DECISIONS.length)}`)) {
      problems.push(`${file}: not in docs/README.md`);
    }
  }
  return problems;
}

export type Repository = {
  // Paths relative to the repository root, with forward slashes.
  readonly files: ReadonlySet<string>;
  readonly read: (file: string) => string;
};

// Why a link of `from` does not lead to a file of the repository, or to a heading of one, if so.
export function linkProblem(from: string, target: string, repository: Repository): string | null {
  if (/^[a-z][a-z\d+.-]*:/i.test(target)) return null;
  const hash = target.indexOf('#');
  const file = hash < 0 ? target : target.slice(0, hash);
  const anchor = hash < 0 ? '' : target.slice(hash + 1);
  let resolved: string;
  try {
    const decoded = decodeURIComponent(file);
    resolved =
      decoded === ''
        ? from
        : path.posix.normalize(
            decoded.startsWith('/')
              ? decoded.slice(1)
              : path.posix.join(path.posix.dirname(from), decoded),
          );
  } catch {
    return `link to ${target}: not a valid path`;
  }
  resolved = resolved.replace(/\/$/, '');
  const isFile = repository.files.has(resolved);
  const isFolder = () =>
    [...repository.files].some((tracked) => tracked.startsWith(`${resolved}/`));
  if (resolved.startsWith('../') || (!isFile && !isFolder())) {
    return `link to ${target}: ${resolved} is not in the repository`;
  }
  if (anchor === '' || !isFile || !resolved.endsWith('.md')) return null;
  if (!headingAnchors(repository.read(resolved)).has(anchor)) {
    return `link to ${target}: ${resolved} has no heading #${anchor}`;
  }
  return null;
}
