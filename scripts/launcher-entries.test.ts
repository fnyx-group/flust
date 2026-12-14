import { execFileSync } from 'node:child_process';
import path from 'node:path';

const fixtures = path.join(__dirname, '..', 'test', 'fixtures', 'xmltree');

function launchersIn(fixture: string): string[] {
  const output = execFileSync(
    'awk',
    ['-f', path.join(__dirname, 'launcher-entries.awk'), path.join(fixtures, `${fixture}.xmltree`)],
    { encoding: 'utf8' },
  );
  return output.split('\n').filter((line) => line !== '');
}

describe('launcher-entries.awk', () => {
  it('finds the two aliases of the discreet mode, with whether each is enabled', () => {
    expect(launchersIn('vpn-filter')).toEqual([
      'org.fnyxgroup.flust.DiscreetIdentity false',
      'org.fnyxgroup.flust.DefaultIdentity true',
    ]);
  });

  it('finds a launcher activity, enabled when it does not say', () => {
    expect(launchersIn('clean')).toEqual(['.Main true']);
  });

  it('leaves out an alias that only opens URLs', () => {
    expect(launchersIn('activity-alias')).toEqual(['.Main true']);
  });
});
