// Checks the repository against the text rules of the website's scripts/check.py: every internal
// link of the Markdown files leads to a tracked file, and to a heading of it when it names one, and
// no tracked text file holds a forbidden character, apart from the lists and the license texts
// kept as published. Each decision also has a number of its own and is in docs/README.md. It prints the problems it finds and exits with 1, or prints one summary line
// and exits with 0. CI runs it (.github/workflows/ci.yml):
//
//   pnpm check:docs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import {
  decisionProblems,
  forbiddenCharacters,
  linkProblem,
  markdownLinks,
  UNSCANNED,
} from './docs/rules.ts';

const root = path.resolve(import.meta.dirname, '..');
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file !== '' && fs.existsSync(path.join(root, file)));
const files = new Set(tracked);
const decoder = new TextDecoder('utf-8', { fatal: true });

// Null for a binary file: one with a zero byte or that is not UTF-8.
function textOf(file: string): string | null {
  const bytes = fs.readFileSync(path.join(root, file));
  if (bytes.subarray(0, 8000).includes(0)) return null;
  try {
    return decoder.decode(bytes);
  } catch {
    return null;
  }
}

const problems: string[] = [];
let scanned = 0;
let links = 0;
let markdown = 0;
const repository = { files, read: (file: string) => textOf(file) ?? '' };

for (const file of tracked) {
  if (UNSCANNED.some((folder) => file.startsWith(folder))) continue;
  const text = textOf(file);
  if (text === null) continue;
  scanned += 1;
  for (const { line, message } of forbiddenCharacters(text))
    problems.push(`${file}:${line}: ${message}`);
  if (!file.endsWith('.md')) continue;
  markdown += 1;
  for (const link of markdownLinks(text)) {
    links += 1;
    const problem = linkProblem(file, link.target, repository);
    if (problem !== null) problems.push(`${file}:${link.line}: ${problem}`);
  }
}

problems.push(...decisionProblems(files, repository.read('docs/README.md')));

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `${scanned} text files without a forbidden character, ${links} links in ${markdown} Markdown files.`,
);
