import fs from 'node:fs';
import path from 'node:path';

import { readPublicSuffixes } from './suffixes';

const lists = path.join(__dirname, '..', '..', 'lists');

describe('readPublicSuffixes', () => {
  it('reads names, wildcards and their exceptions', () => {
    const suffixes = readPublicSuffixes(
      '// a comment\n\nexample\ngob.example\n*.city.example\n!own.city.example\nbücher.example\n',
    );
    for (const name of ['gob.example', 'any.city.example', 'xn--bcher-kva.example']) {
      expect(suffixes.has(name)).toBe(true);
    }
    for (const name of ['own.city.example', 'a.gob.example', 'a.any.city.example', 'b.example']) {
      expect(suffixes.has(name)).toBe(false);
    }
  });

  it('takes a machine rented from a company for a name like any other', () => {
    const suffixes = readPublicSuffixes(
      '// ===BEGIN PRIVATE DOMAINS===\nhost.example\n*.compute.example\n',
    );
    expect(suffixes.has('host.example')).toBe(true);
    expect(suffixes.has('ec2-1.compute.example')).toBe(false);
  });

  it('knows the suffixes that a source listed', () => {
    const file = path.join(lists, 'public-suffixes', 'list');
    const suffixes = readPublicSuffixes(fs.readFileSync(file, 'utf8'));
    for (const name of ['gob.mx', 'bologna.it', 'tochigi.jp', 'duckdns.org', 'co.uk']) {
      expect(suffixes.has(name)).toBe(true);
    }
    expect(suffixes.has('freepik.com')).toBe(false);
  });
});
