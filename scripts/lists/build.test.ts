import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildLists } from './build';
import { compile } from './compile';
import { sourceLineName, withParents } from './domains';
import { Category, SOURCES } from './layout';

const fixtures = path.join(__dirname, '..', '..', 'test', 'fixtures');
const fixture = path.join(fixtures, 'filter-lists');

describe('buildLists', () => {
  const { entries, aiNudifyOrigins, stats } = buildLists(fixture);

  it('normalizes the names of every source', () => {
    expect(entries.get('video.adult-two.example')).toBe(Category.adult);
    expect(entries.get('xn--bcher-kva.example')).toBe(Category.adult);
    expect(stats.sources.find((source) => source.file === 'sinfonietta/list')).toEqual({
      file: 'sinfonietta/list',
      category: 'adult',
      entries: 1,
      invalid: 1,
    });
  });

  it('blocks the AI source and the own AI list under AI nudify', () => {
    expect(entries.get('nudify.example')).toBe(Category.aiNudify);
    expect(entries.get('deepfake.example')).toBe(Category.aiNudify);
  });

  it('records the files that bring each AI nudify name, before the exceptions', () => {
    expect(aiNudifyOrigins).toEqual(
      new Map([
        ['nudify.example', ['aegis/ai-adult']],
        ['companion.example', ['aegis/ai-adult']],
        ['deepfake.example', ['flust/ai-nudify.txt']],
      ]),
    );
  });

  it('removes an exception and every name under it', () => {
    expect(entries.has('safe.excepted.example')).toBe(false);
    expect(entries.has('antivirus.example')).toBe(false);
    expect(entries.has('companion.example')).toBe(false);
    expect(stats.removedByExceptions).toBe(3);
  });

  it('keeps the bypass names and the Google domains', () => {
    expect(entries.get('use-application-dns.net')).toBe(Category.bypass);
    expect(entries.get('vpn.example')).toBe(Category.bypass);
    expect(entries.get('google.fr')).toBe(Category.google);
  });

  it('counts the domains each adult source alone lists', () => {
    expect(stats.onlyIn).toEqual({ shadowwhisperer: 2, sinfonietta: 1, '4skinskywalker': 3 });
  });

  // The Kotlin tests read the committed file: both sides must agree on it.
  it('compiles to the committed fixture', () => {
    const committed = fs.readFileSync(path.join(fixtures, 'filter-lists.bin'));

    expect(compile(entries).equals(committed)).toBe(true);
  });

  it('refuses lists that fail the check', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'filter-lists-'));
    try {
      fs.cpSync(fixture, root, { recursive: true });
      fs.rmSync(path.join(root, 'sources/aegis/LICENSE'));

      expect(() => buildLists(root)).toThrow('sources/aegis: no LICENSE file');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  // The fixture with lines added to flust's own lists.
  function buildWith(added: Record<string, string>) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'filter-lists-'));
    try {
      fs.cpSync(fixture, root, { recursive: true });
      for (const [file, names] of Object.entries(added)) {
        const lines = names.split(' ').map((name) => `${name} # fixture, checked 2026-11-19\n`);
        fs.appendFileSync(path.join(root, 'flust', file), lines.join(''));
      }
      return buildLists(root).entries;
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }

  it.each(['exceptions.txt', 'exceptions-alone.txt'])(
    'refuses an exception of %s under a name that stays blocked',
    (file) => {
      expect(() => buildWith({ [file]: 'video.adult-two.example' })).toThrow(
        'Exceptions under a name that stays blocked: video.adult-two.example',
      );
    },
  );

  // A source listed gob.mx, and every site of the Mexican government was blocked.
  it.each(['gob.example', 'any.city.example'])('refuses the public suffix %s', (name) => {
    expect(() => buildWith({ 'ai-nudify.txt': name })).toThrow(
      `Public suffixes that stay blocked: ${name}`,
    );
  });

  it('takes a public suffix out alone, and keeps the names under it', () => {
    const names = { 'ai-nudify.txt': 'gob.example adult.gob.example' };
    const entries = buildWith({ ...names, 'exceptions-alone.txt': 'gob.example' });
    expect(entries.has('gob.example')).toBe(false);
    expect(entries.has('adult.gob.example')).toBe(true);
    expect(() => buildWith({ ...names, 'exceptions.txt': 'gob.example' })).toThrow(
      'Public suffixes that belong in exceptions-alone.txt: gob.example',
    );
  });
});

describe('the committed lists', () => {
  const lists = path.join(__dirname, '..', '..', 'lists');
  const { entries } = buildLists(lists);
  const blocks = (name: string) =>
    withParents(name).some(
      (parent) =>
        ((entries.get(parent) ?? 0) & (Category.adult | Category.aiNudify | Category.bypass)) !== 0,
    );
  const namesOf = (file: string) =>
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => line.split('#')[0]?.trim() ?? '')
      .filter((line) => line !== '');

  // One is an adult site, the other a way around the filter.
  const COMMON_AND_BLOCKED = ['playboy.com', 'torproject.org'];

  it('leave the common sites open', () => {
    const common = namesOf(path.join(fixtures, 'common-sites.txt'));
    expect(common.length).toBeGreaterThan(4_000);
    expect(common.filter(blocks)).toEqual(COMMON_AND_BLOCKED);
  });

  // The audit of 28 December 2026 found these blocked.
  it.each([
    'www.gob.mx',
    'www.segob.gob.mx',
    'www.comune.bologna.it',
    'www.pref.tochigi.jp',
    'www.freepik.com',
    'en.softonic.com',
    'www.ask.com',
    'mail.163.com',
    'www.nate.com',
    'www.filmweb.pl',
    'www.menshealth.com',
    'www.eonline.com',
    'www.complex.com',
    'survey.eu.qualtrics.com',
    'app.branch.io',
    'www.awin1.com',
    'unece.org',
    'click.exacttarget.com',
    'www.kinopoisk.ru',
    'booth.pm',
    'promodj.com',
    'www.163.com',
    'tracking.go2cloud.org',
    'ekstrabladet.dk',
    'home.duckdns.org',
  ])('leave the ordinary site %s open', (name) => {
    expect(blocks(name)).toBe(false);
  });

  // Names under a public suffix, or under an ordinary site, that a source lists by themselves.
  it.each([
    'cfcd.duckdns.org',
    'xxx.startpagina.nl',
    'xnxx-app.en.softonic.com',
    'directoffers.go2cloud.org',
    'amator.sex.hu',
    // A directory that also lists adult tools.
    'theresanaiforthat.com',
  ])('still block %s', (name) => {
    expect(blocks(name)).toBe(true);
  });

  it('have no exception that takes nothing out', () => {
    const sources = SOURCES.flatMap((source) =>
      source.files.map((file) => path.join(lists, 'sources', source.name, file.name)),
    );
    const listed = new Set(
      sources.flatMap((file) =>
        fs
          .readFileSync(file, 'utf8')
          .split('\n')
          .map((line) => sourceLineName(line)?.toLowerCase())
          .flatMap((name) => (name === undefined ? [] : withParents(name))),
      ),
    );
    const own = ['exceptions.txt', 'exceptions-alone.txt'].flatMap((file) =>
      namesOf(path.join(lists, 'flust', file)),
    );
    expect(own.filter((name) => !listed.has(name))).toEqual([]);
  });

  it('build without a problem or a hash collision', () => {
    expect(() => compile(entries)).not.toThrow();
    expect(entries.size).toBeGreaterThan(100_000);
  });

  // aegis's ai-adult list brings them, so flust/ai-nudify.txt holds only the names no source has.
  it.each([
    'janitorai.com',
    'chub.ai',
    'cloth-off.io',
    'cloth-off.ai',
    'clothoff.info',
    'clothes-remover.com',
    'undressai.io',
    'drawnudes.com',
    'deepnude.to',
    'deepnudeapp.com',
    'deepfakesweb.com',
    'nudify.cc',
    'ai-nudes.com',
    'ainudes.com',
    'nsfwgen.com',
    'xpictures.io',
  ])('block %s under AI nudify', (name) => {
    expect(entries.get(name)! & Category.aiNudify).toBe(Category.aiNudify);
  });

  // Sites whose main purpose is adult content are blocked, not general platforms that hold some.
  it.each([
    'vk.com',
    'ok.ru',
    '4chan.org',
    '9gag.com',
    'deviantart.com',
    'www.deviantart.com',
    'character.ai',
    'replika.com',
  ])('leave the general platform %s open', (name) => {
    expect(entries.has(name)).toBe(false);
  });

  // Help to quit porn is not adult content, even when a source lists it for its name.
  it.each(['saauk.info', 'stopporn.fr', 'nakedtruthproject.com', 'www.mouvementdunid.org'])(
    'leave the help site %s open',
    (name) => {
      expect(withParents(name).filter((parent) => entries.has(parent))).toEqual([]);
    },
  );

  // flust reaches Quad9 by address, so strict mode can block its name for every app.
  it('block the names of DoH providers in strict mode, Quad9 included', () => {
    for (const name of ['dns.quad9.net', 'dns.google', 'use-application-dns.net']) {
      expect(entries.get(name)! & Category.bypass).toBe(Category.bypass);
    }
  });

  // The names that people find in the guides of the largest providers. The first four were open.
  it.each([
    'cloudflare-dns.com',
    'dns.nextdns.io',
    'dns.adguard-dns.com',
    'dns.google.com',
    'a1b2c3.dns.nextdns.io',
    'family.adguard-dns.com',
    'mozilla.cloudflare-dns.com',
    'dns.mullvad.net',
    'freedns.controld.com',
    'common.dot.dns.yandex.net',
    'dns.opendns.com',
    'dns.umbrella.com',
    'dns12.quad9.net',
    'doh.pub',
    'dns.pub',
    'dot.pub',
    'doh.360.cn',
  ])('block the secure DNS server %s', (name) => {
    expect(blocks(name)).toBe(true);
  });

  // The Kotlin tests run strict mode on the names of lists/flust/bypass.txt: the build must keep
  // DNS.SB's, which flust reaches by address, whatever the sources and the exceptions hold.
  it.each(['dns.sb', 'doh.dns.sb', 'dot.sb', 'doh.sb', 'doq.sb'])(
    'block %s in strict mode',
    (name) => {
      expect((entries.get(name) ?? 0) & Category.bypass).toBe(Category.bypass);
    },
  );
});
