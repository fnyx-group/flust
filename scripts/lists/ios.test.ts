import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { LIST_LICENSES } from '@/features/settings/list-licenses';

import {
  IOS_DOMAIN_LIMIT,
  IOS_DOMAINS_FILE,
  iosDomains,
  iosDomainsSwift,
  parseCandidates,
  selectIosDomains,
  type AppleResult,
  type Candidate,
  type Group,
} from './ios';

const repository = path.join(__dirname, '..', '..');
const fixture = path.join(repository, 'test', 'fixtures', 'filter-lists');
const lists = path.join(repository, 'lists');

function candidate(name: string, group: Group, apple: AppleResult = 'untested'): Candidate {
  return {
    name,
    group,
    sources: ['aegis/ai-adult'],
    classified: '2026-12-19',
    apple: { result: apple, ios: apple === 'untested' ? null : '26.2' },
  };
}

function names(count: number, group: Group): Candidate[] {
  return Array.from({ length: count }, (_, index) =>
    candidate(`site${String(index).padStart(2, '0')}.g${group}.example`, group),
  );
}

describe('parseCandidates', () => {
  it('reads the subdomains line, the candidates and their test results', () => {
    const { subdomains, candidates, problems } = parseCandidates(
      [
        '# comment',
        'subdomains  blocked  26.2',
        '',
        'nudify.example    1  aegis/ai-adult  2026-12-19  untested  -     # name: nudify',
        'face.example      2  aegis/ai-adult,flust/ai-nudify.txt  2026-12-19  allowed  26',
        'chat.example      4  aegis/ai-adult  2026-12-19  blocked   26.2.1',
      ].join('\n'),
    );

    expect(problems).toEqual([]);
    expect(subdomains).toEqual({ result: 'blocked', ios: '26.2' });
    expect(candidates).toEqual([
      {
        name: 'nudify.example',
        group: 1,
        sources: ['aegis/ai-adult'],
        classified: '2026-12-19',
        apple: { result: 'untested', ios: null },
      },
      {
        name: 'face.example',
        group: 2,
        sources: ['aegis/ai-adult', 'flust/ai-nudify.txt'],
        classified: '2026-12-19',
        apple: { result: 'allowed', ios: '26' },
      },
      {
        name: 'chat.example',
        group: 4,
        sources: ['aegis/ai-adult'],
        classified: '2026-12-19',
        apple: { result: 'blocked', ios: '26.2.1' },
      },
    ]);
  });

  it('fails on a candidate without a group', () => {
    const {
      candidates,
      names: listed,
      problems,
    } = parseCandidates(
      [
        'subdomains untested -',
        'a.example  -  aegis/ai-adult  2026-12-19  untested  -',
        'b.example  6  aegis/ai-adult  2026-12-19  untested  -',
        'c.example',
      ].join('\n'),
    );

    expect(candidates).toEqual([]);
    expect([...listed]).toEqual(['a.example', 'b.example', 'c.example']);
    expect(problems).toEqual([
      'ios/candidates.txt:2: a.example has no group, expected 1 to 5',
      'ios/candidates.txt:3: b.example has no group, expected 1 to 5',
      'ios/candidates.txt:4: c.example has no group, expected 1 to 5',
    ]);
  });

  it('fails on a line it cannot read', () => {
    const { problems } = parseCandidates(
      [
        'subdomains untested',
        'Upper.example  1  aegis/ai-adult  2026-12-19  untested  -',
        'a.example  1  aegis/ai-adult  2026-12-19  untested',
        'b.example  1  aegis/ai-adult  yesterday  untested  -',
        'c.example  1  aegis/ai-adult  2026-12-19  maybe  -',
        'd.example  1  aegis/ai-adult  2026-12-19  untested  26.2',
        'e.example  1  aegis/ai-adult  2026-12-19  blocked  -',
        'e.example  1  aegis/ai-adult  2026-12-19  untested  -',
        'subdomains  blocked  26.2',
      ].join('\n'),
    );

    expect(problems).toEqual([
      'ios/candidates.txt:1: expected "subdomains <result> <ios>"',
      'ios/candidates.txt:2: Upper.example is not a lowercase ASCII domain',
      'ios/candidates.txt:3: expected "name group sources classified result ios"',
      'ios/candidates.txt:4: b.example has no day of classification',
      'ios/candidates.txt:5: "maybe" is not untested, blocked or allowed',
      'ios/candidates.txt:6: an untested name has "-" as its iOS version',
      'ios/candidates.txt:7: "-" is not the iOS version of the test',
      'ios/candidates.txt:8: e.example is listed twice',
      'ios/candidates.txt:9: a second "subdomains" line',
    ]);
  });

  it('fails without a subdomains line', () => {
    const { subdomains, problems } = parseCandidates(
      'a.example  1  aegis/ai-adult  2026-12-19  untested  -\n',
    );

    expect(subdomains).toEqual({ result: 'untested', ios: null });
    expect(problems).toEqual(['ios/candidates.txt: no "subdomains" line']);
  });
});

describe('selectIosDomains', () => {
  it('sorts by group, then by name as ASCII', () => {
    const chosen = selectIosDomains(
      [
        candidate('chat.example', 4),
        candidate('other.example', 5),
        candidate('ainudes.example', 1),
        candidate('ai-nudes.example', 1),
        candidate('aihentai.example', 3),
        candidate('Z.example', 2),
        candidate('a.example', 2),
      ],
      'untested',
    );

    expect(chosen).toEqual([
      'ai-nudes.example',
      'ainudes.example',
      'Z.example',
      'a.example',
      'aihentai.example',
      'chat.example',
      'other.example',
    ]);
  });

  it('leaves out what Apple blocks by itself, and keeps what is allowed or untested', () => {
    const chosen = selectIosDomains(
      [
        candidate('blocked.example', 1, 'blocked'),
        candidate('allowed.example', 1, 'allowed'),
        candidate('untested.example', 1),
      ],
      'untested',
    );

    expect(chosen).toEqual(['allowed.example', 'untested.example']);
  });

  it(`keeps the first ${IOS_DOMAIN_LIMIT}`, () => {
    const chosen = selectIosDomains([...names(30, 5), ...names(30, 1)], 'untested');

    expect(chosen).toHaveLength(IOS_DOMAIN_LIMIT);
    expect(chosen.slice(0, 30)).toEqual(names(30, 1).map(({ name }) => name));
    expect(chosen[30]).toBe('site00.g5.example');
    expect(chosen[44]).toBe('site14.g5.example');
  });

  it('keeps a name and its subdomain until a test shows blocking the name blocks both', () => {
    const candidates = [candidate('chat.example', 4), candidate('venus.chat.example', 4)];

    expect(selectIosDomains(candidates, 'untested')).toEqual([
      'chat.example',
      'venus.chat.example',
    ]);
    expect(selectIosDomains(candidates, 'allowed')).toEqual(['chat.example', 'venus.chat.example']);
    expect(selectIosDomains(candidates, 'blocked')).toEqual(['chat.example']);
  });

  it('gives a parent the place of the subdomain it covers', () => {
    const chosen = selectIosDomains(
      [
        ...names(IOS_DOMAIN_LIMIT, 2),
        candidate('x.parent.example', 1),
        candidate('parent.example', 5),
      ],
      'blocked',
    );

    expect(chosen).toHaveLength(IOS_DOMAIN_LIMIT);
    expect(chosen[0]).toBe('parent.example');
    expect(chosen).not.toContain('x.parent.example');
  });

  it('sorts a parent at the name of the subdomain it covers, within that group', () => {
    const chosen = selectIosDomains(
      [
        ...Array.from({ length: 44 }, (_, index) =>
          candidate(`a-${String(index).padStart(2, '0')}.example`, 1),
        ),
        candidate('a.zz.example', 1),
        candidate('b.example', 1),
        candidate('zz.example', 5),
      ],
      'blocked',
    );

    expect(chosen).toHaveLength(IOS_DOMAIN_LIMIT);
    expect(chosen[44]).toBe('zz.example');
    expect(chosen).not.toContain('a.zz.example');
    expect(chosen).not.toContain('b.example');
  });

  it('gives a parent the first group of every subdomain it covers, at any depth', () => {
    const chosen = selectIosDomains(
      [
        candidate('a.example', 3),
        candidate('deep.b.parent.example', 1),
        candidate('b.parent.example', 4),
        candidate('parent.example', 5),
      ],
      'blocked',
    );

    expect(chosen).toEqual(['parent.example', 'a.example']);
  });

  it('keeps the groups as they are until a test shows blocking a name blocks its subdomains', () => {
    const chosen = selectIosDomains(
      [candidate('x.parent.example', 1), candidate('parent.example', 5), candidate('a.example', 3)],
      'untested',
    );

    expect(chosen).toEqual(['x.parent.example', 'a.example', 'parent.example']);
  });

  it('keeps a subdomain whose parent Apple already blocks by itself', () => {
    const candidates = [
      candidate('chat.example', 4, 'blocked'),
      candidate('venus.chat.example', 4),
    ];

    expect(selectIosDomains(candidates, 'blocked')).toEqual(['venus.chat.example']);
  });

  it('fills free places with the adult and AI test set sites Apple lets through, in order', () => {
    const chosen = selectIosDomains(
      [candidate('kept.example', 1), candidate('apple.example', 1, 'blocked')],
      'untested',
      [
        { name: 'zz.example', category: 'adult', apple: 'allowed' },
        { name: 'blocked.example', category: 'adult', apple: 'blocked' },
        { name: 'untested.example', category: 'aiNudify', apple: 'untested' },
        { name: 'apple.example', category: 'aiNudify', apple: 'allowed' },
        { name: 'kept.example', category: 'aiNudify', apple: 'allowed' },
        { name: 'aa.example', category: 'aiNudify', apple: 'allowed' },
        { name: 'zz.example', category: 'adult', apple: 'allowed' },
        { name: 'late.example', category: 'adult', apple: 'allowed' },
      ],
      3,
    );

    expect(chosen).toEqual(['kept.example', 'zz.example', 'aa.example']);
  });

  it('never fills a place with a popular site of the test set, even one Apple lets through', () => {
    const chosen = selectIosDomains(
      [candidate('kept.example', 1)],
      'untested',
      [
        { name: 'popular.example', category: 'popular', apple: 'allowed' },
        { name: 'search.example', category: 'popular', apple: 'untested' },
        { name: 'adult.example', category: 'adult', apple: 'allowed' },
      ],
      45,
    );

    expect(chosen).toEqual(['kept.example', 'adult.example']);
  });

  it('gives the same names whatever the order of the candidates', () => {
    const candidates = [...names(20, 3), ...names(20, 2), ...names(20, 4)];

    expect(selectIosDomains([...candidates].reverse(), 'untested')).toEqual(
      selectIosDomains(candidates, 'untested'),
    );
  });
});

describe('iosDomains', () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'filter-lists-'));
    fs.cpSync(fixture, root, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const file = () => path.join(root, 'ios', 'candidates.txt');
  const edit = (change: (text: string) => string) =>
    fs.writeFileSync(file(), change(fs.readFileSync(file(), 'utf8')));

  it('chooses among the AI nudify names of every source and of the own list', () => {
    const { names: chosen, candidates, sources } = iosDomains(root);

    expect(chosen).toEqual(['nudify.example', 'deepfake.example']);
    expect(candidates.map(({ name }) => name).sort()).toEqual([
      'deepfake.example',
      'nudify.example',
    ]);
    expect(sources).toEqual(['aegis']);
  });

  it('leaves out the exceptions', () => {
    edit((text) => `${text}companion.example 4 aegis/ai-adult 2026-12-19 untested -\n`);

    expect(() => iosDomains(root)).toThrow(
      'companion.example: no longer a candidate, remove its line',
    );
  });

  it('fails on a candidate without a line', () => {
    edit((text) => text.replace(/^nudify\.example.*$/m, ''));

    expect(() => iosDomains(root)).toThrow(
      'nudify.example: a candidate with no line in lists/ios/candidates.txt',
    );
  });

  it('fails on a candidate without a group', () => {
    edit((text) => text.replace(/^(nudify\.example\s+)1/m, '$1-'));

    expect(() => iosDomains(root)).toThrow(
      /ios\/candidates\.txt:\d+: nudify\.example has no group, expected 1 to 5$/,
    );
  });

  it('fails on a line that is no longer a candidate', () => {
    edit((text) => `${text}gone.example 1 aegis/ai-adult 2026-12-19 untested -\n`);

    expect(() => iosDomains(root)).toThrow('gone.example: no longer a candidate, remove its line');
  });

  it('fails on sources that do not bring the name', () => {
    edit((text) => text.replace(/^(deepfake\.example\s+2\s+)\S+/m, '$1aegis/ai-adult'));

    expect(() => iosDomains(root)).toThrow(
      'deepfake.example: its sources are flust/ai-nudify.txt, not aegis/ai-adult',
    );
  });

  it('fails without the candidates file', () => {
    fs.rmSync(file());

    expect(() => iosDomains(root)).toThrow('lists/ios/candidates.txt is missing');
  });
});

describe('iosDomainsSwift', () => {
  it('writes the names as a Swift array', () => {
    expect(iosDomainsSwift(['a.example', 'b.example'])).toContain(
      'enum FilterDomains {\n  static let names: [String] = [\n    "a.example",\n    "b.example",\n  ]\n}\n',
    );
  });

  it(`fails on more than ${IOS_DOMAIN_LIMIT} names`, () => {
    const many = Array.from({ length: IOS_DOMAIN_LIMIT + 1 }, (_, index) => `s${index}.example`);

    expect(() => iosDomainsSwift(many)).toThrow('46 iPhone domains, more than 45');
    expect(() => iosDomainsSwift(many.slice(1))).not.toThrow();
  });

  it('fails on a name that is not a lowercase ASCII domain', () => {
    expect(() => iosDomainsSwift(['a.example', 'Bad"name'])).toThrow(
      'Not lowercase ASCII domains: Bad"name',
    );
  });
});

describe('the committed iPhone domains', () => {
  const { names: chosen, candidates, sources } = iosDomains(lists);

  it(`are ${IOS_DOMAIN_LIMIT} of the candidates`, () => {
    expect(chosen).toHaveLength(IOS_DOMAIN_LIMIT);
    expect(candidates.length).toBeGreaterThan(IOS_DOMAIN_LIMIT);
  });

  // Regenerate with: node scripts/build-lists.ts --ios modules/flust-filter/ios/FilterDomains.swift
  it(`match ${IOS_DOMAINS_FILE}`, () => {
    expect(fs.readFileSync(path.join(repository, IOS_DOMAINS_FILE), 'utf8')).toBe(
      iosDomainsSwift(chosen),
    );
  });

  it.each(['cloth-off.io', 'clothoff.info', 'undressai.io', 'nudify.cc', 'deepnude.to'])(
    'keep the nudify site %s',
    (name) => {
      expect(chosen).toContain(name);
    },
  );

  it('credit on the iPhone the sources of the names it ships, and no other', () => {
    expect(
      LIST_LICENSES.filter(({ iphone }) => iphone)
        .map(({ source }) => source)
        .sort(),
    ).toEqual(sources);
  });
});
