import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { DEVELOPMENT_MODULES } from '../plugins/with-production-modules';

const script = path.join(__dirname, 'check-ios-pods.sh');
const fixtures = path.join(__dirname, '..', 'test', 'fixtures', 'podfile-lock');

function check(file: string) {
  const run = spawnSync('bash', [script, file], { encoding: 'utf8' });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

// The pod a package's podspec names: expo-manifests is EXManifests, for example. The podspec is at
// the root of the package or in its ios folder.
function podName(module: string): string {
  const root = path.dirname(
    require.resolve(`${module}/package.json`, {
      paths: [path.dirname(require.resolve('expo-dev-client/package.json'))],
    }),
  );
  const podspec = [root, path.join(root, 'ios')]
    .filter((dir) => existsSync(dir))
    .flatMap((dir) =>
      readdirSync(dir)
        .filter((file) => file.endsWith('.podspec'))
        .map((file) => path.join(dir, file)),
    )[0];
  if (podspec === undefined) throw new Error(`No podspec for ${module}`);
  const match = /s\.name\s*=\s*['"]([^'"]+)['"]/.exec(readFileSync(podspec, 'utf8'));
  const name = match?.[1];
  if (name === undefined) throw new Error(`No pod name in the podspec of ${module}`);
  return name;
}

describe('check-ios-pods.sh', () => {
  it('passes the pods of a production build', () => {
    const run = check(path.join(fixtures, 'production.lock'));
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('no module of the development build');
  });

  it('names every module of the development build it finds', () => {
    const run = check(path.join(fixtures, 'development.lock'));
    expect(run.status).toBe(1);
    for (const pod of [
      'expo-dev-client',
      'expo-dev-launcher',
      'expo-dev-menu',
      'expo-dev-menu-interface',
      'EXManifests',
      'EXJSONUtils',
      'EXUpdatesInterface',
      'ExpoDomWebView',
    ]) {
      expect(run.stderr).toContain(`  ${pod}\n`);
    }
  });

  it('finds a module that only another pod depends on', () => {
    const run = check(path.join(fixtures, 'one-dependency.lock'));
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('  EXManifests\n');
    expect(run.stderr).not.toContain('ExpoModulesCore');
  });

  it('cannot check what is not a Podfile.lock', () => {
    expect(check(path.join(fixtures, 'missing.lock')).status).toBe(2);
    expect(check(path.join(__dirname, 'check-ios-pods.sh')).status).toBe(2);
  });

  it('looks for the pods of the modules the production Podfile leaves out', () => {
    const array = /^development_pods=\(\n([^)]*)\)$/m.exec(readFileSync(script, 'utf8'));
    const listed = (array?.[1] ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    expect(listed.sort()).toEqual(DEVELOPMENT_MODULES.map(podName).sort());
  });
});
