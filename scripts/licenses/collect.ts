import fs from 'node:fs';
import path from 'node:path';

import type { Shipped } from './notices.ts';
import type { LockedPod } from './podfile-lock.ts';
import { spdxOfPom, type PomLicense } from './spdx.ts';

// What `pnpm licenses list --prod --json` prints: packages grouped by license, each with the
// folders it is installed in.
export type PnpmLicenses = Record<
  string,
  readonly { name: string; versions: readonly string[]; paths: readonly string[] }[]
>;

// What scripts/licenses/report.gradle writes.
export type AndroidReport = {
  maven: readonly {
    group: string;
    name: string;
    version: string;
    pom: string;
    licenses: readonly PomLicense[];
  }[];
  projects: readonly { path: string; dir: string }[];
};

// licenses/overrides.json: the license or the text of a dependency that does not ship them in a
// form the build can read. Keys are `npm:<name>` or `maven:<group>:<name>`, one dependency each:
// a key for a whole Maven group would give its text to any new module of the group, whatever
// that module's own license.
export type Overrides = Record<string, { license?: string; text: string }>;

// Code compiled or copied into the app without a module or a pod of its own. Its text is a file of
// licenses/texts, or a file of the repository, such as the LICENSE of code copied into a flust pod.
// Its version is read from a file of the repository, is the version of the dependency that bundles
// it, or, on iOS, the version of a pod in the Podfile.lock, alone or, with `of: 'pod:<name>'`, after
// the pod's name, as for code that a downloaded pod bundles.
type Components = Record<
  string,
  {
    name: string;
    license: string;
    text: string | { file: string };
    version: { file: string; pattern: string } | { of: string } | { pod: string };
  }
>;

// licenses/native.json: the components of the APK, which dependencies each native library holds,
// and which ones each notice file of the APK belongs to.
export type NativeConfig = {
  components: Components;
  libraries: Record<string, readonly string[]>;
  notices: Record<string, readonly string[]>;
};

// licenses/ios.json: the components of the iOS app, and what each pod holds when it does not come
// from an npm package, or holds more than its package: a pod that CocoaPods downloads or that
// pod install generates, the code compiled into a pod of a package, such as SQLCipher, and the
// code of others copied into a flust pod, such as the reference Argon2 code in FlustBackup.
export type IosConfig = {
  components: Components;
  pods: Record<string, readonly string[]>;
};

// What the APK holds that the Gradle report cannot show: native libraries by file name, and
// notice files by path.
export type ApkContents = { libraries: readonly string[]; notices: readonly string[] };

type Package = { name: string; version: string; license: string; dir: string };

// LICENSE, LICENSE.md, LICENSE_FONT, LICENSE-MIT, COPYING, NOTICE and the like: a package can
// ship several, such as the fonts with the OFL apart from the code's license.
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([._-][a-z0-9]+)?(\.(md|txt|markdown))?$/i;

const OVERRIDE_KEY = /^(npm:[^:]+|maven:[^:]+:[^:]+)$/;

// How a platform says what its native code holds: the map, the name of the build in the problems,
// and each kind of holder the build has, such as native libraries or pods, with what the map lists
// for them.
type Holdings = {
  readonly config: string;
  readonly build: string;
  readonly kinds: readonly {
    kind: string;
    found: readonly string[];
    listed: Record<string, readonly string[]>;
  }[];
};

// A module of a package: the folder after the last node_modules of its path.
const PACKAGE_SOURCE = /^((?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/@][^/]*)\//;

export class Collector {
  readonly problems: string[] = [];
  private readonly usedOverrides = new Set<string>();
  private readonly production = new Map<string, Package>();

  private readonly root: string;
  private readonly texts: string;
  private readonly overrides: Overrides;

  constructor(root: string, texts: string, overrides: Overrides, pnpm: PnpmLicenses) {
    this.root = root;
    this.texts = texts;
    this.overrides = overrides;
    for (const key of Object.keys(overrides)) {
      if (!OVERRIDE_KEY.test(key)) {
        this.problems.push(`${key}: an override names one npm package or one Maven module`);
      }
    }
    for (const [license, packages] of Object.entries(pnpm)) {
      for (const entry of packages) {
        entry.paths.forEach((dir, index) => {
          const version = entry.versions[index] ?? entry.versions[0] ?? '';
          this.production.set(fs.realpathSync(dir), { name: entry.name, version, license, dir });
        });
      }
    }
  }

  // The packages whose code is in the JavaScript bundle, from its source map. Each module sits
  // under the last node_modules of its path; the app's own files sit under none. An entry that is
  // neither fails the run rather than leave a package out of the notices.
  bundled(sources: readonly string[]): Shipped[] {
    const dirs = new Set<string>();
    for (const source of sources) {
      // Metro's virtual modules, such as its polyfills, have no file.
      if (source.startsWith('\u0000')) continue;
      const match = PACKAGE_SOURCE.exec(source);
      if (match === null) {
        if (!this.ownFile(source)) {
          this.problems.push(
            `${source}: in the source map, but neither in a package nor in the app`,
          );
        }
        continue;
      }
      dirs.add(fs.realpathSync(this.inRoot(match[1] ?? '')));
    }
    return [...dirs].flatMap((dir) => this.npm(dir, 'bundle'));
  }

  // The native code of the APK: Maven modules, library projects and what the native libraries
  // hold besides.
  android(report: AndroidReport, native: NativeConfig, apk: ApkContents): Shipped[] {
    const maven = report.maven.flatMap((module) =>
      this.inNodeModules(module.pom) ? this.packageAround(module.pom) : [this.maven(module)],
    );
    const projects = report.projects.flatMap((project) =>
      this.ownModule(project.dir) ? [] : this.packageAround(project.dir),
    );
    const known = new Map([...maven, ...projects].map((entry) => [entry.key, entry]));
    const holdings: Holdings = {
      config: 'licenses/native.json',
      build: 'APK',
      kinds: [
        { kind: 'native library', found: apk.libraries, listed: native.libraries },
        { kind: 'notice', found: apk.notices, listed: native.notices },
      ],
    };
    return [
      ...maven,
      ...projects,
      ...this.components(native.components, holdings, known, new Map()),
    ];
  }

  // The pods of the iOS app, from its Podfile.lock, whose paths are relative to the ios folder.
  // A pod used in place from an npm package is that package, and flust's own pods are not
  // third-party code, unless code of others is copied into one, which a license file in its folder
  // shows: such a pod must be in licenses/ios.json with what it holds. Every other pod must be in
  // licenses/ios.json, which says what it holds: one that pod install writes, and one that
  // CocoaPods downloads, even from a podspec of a package, since what it downloads can be another
  // project's code. Such a pod still counts as its package.
  ios(pods: readonly LockedPod[], config: IosConfig, iosDir: string): Shipped[] {
    const packages: Shipped[] = [];
    // The pods the map must cover, and those of packages that it lists for what else they hold.
    const mapped: string[] = [];
    for (const pod of pods) {
      const location =
        'path' in pod.source
          ? pod.source.path
          : 'podspec' in pod.source
            ? pod.source.podspec
            : null;
      const dir = location === null ? null : path.resolve(iosDir, location);
      if (dir !== null && this.ownModule(dir)) {
        if (pod.name in config.pods) mapped.push(pod.name);
        else this.reportCopiedCode(pod.name, dir);
        continue;
      }
      if (dir !== null && this.inNodeModules(dir)) {
        packages.push(...this.packageAround(dir, 'iOS app'));
        if ('path' in pod.source && !(pod.name in config.pods)) continue;
      }
      mapped.push(pod.name);
    }
    // Most React Native pods are the one react-native package.
    const known = new Map(packages.map((entry) => [entry.key, entry]));
    const holdings: Holdings = {
      config: 'licenses/ios.json',
      build: 'iOS app',
      kinds: [{ kind: 'pod', found: mapped, listed: config.pods }],
    };
    const versions = new Map(pods.map((pod) => [pod.name, pod.version]));
    return [...known.values(), ...this.components(config.components, holdings, known, versions)];
  }

  // The overrides of the given kinds, such as maven, that nothing used. An npm override may serve
  // the other platform only: the test of the committed notices checks those.
  unusedOverrides(kinds: readonly string[]): string[] {
    return Object.keys(this.overrides).filter(
      (key) => kinds.includes(key.split(':')[0] ?? '') && !this.usedOverrides.has(key),
    );
  }

  private override(key: string) {
    const found = this.overrides[key];
    if (found !== undefined) this.usedOverrides.add(key);
    return found;
  }

  private readText(file: string): string {
    return fs.readFileSync(path.join(this.texts, file), 'utf8');
  }

  private componentText(text: Components[string]['text']): string {
    return typeof text === 'string'
      ? this.readText(text)
      : fs.readFileSync(path.join(this.root, text.file), 'utf8');
  }

  // A flust pod that licenses/ios.json does not list must hold flust's code only.
  private reportCopiedCode(pod: string, dir: string) {
    if (!fs.existsSync(dir)) return;
    const licenses = (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((file) => LICENSE_FILE.test(path.basename(file)))
      .sort();
    for (const file of licenses) {
      this.problems.push(
        `${pod}: flust pod with ${file}, code of others missing from licenses/ios.json`,
      );
    }
  }

  private npm(dir: string, origin: string): Shipped[] {
    const found = this.production.get(dir);
    if (found === undefined) {
      this.problems.push(`${dir}: shipped in the ${origin} but not a production dependency`);
      return [];
    }
    const key = `npm:${found.name}`;
    const override = this.override(key);
    const files = fs
      .readdirSync(dir)
      .filter((name) => LICENSE_FILE.test(name))
      .sort();
    const text =
      override !== undefined
        ? this.readText(override.text)
        : files.map((name) => fs.readFileSync(path.join(dir, name), 'utf8').trim()).join('\n\n');
    return [
      {
        key,
        name: found.name,
        version: found.version,
        license: override?.license ?? found.license,
        text,
      },
    ];
  }

  private maven(module: AndroidReport['maven'][number]): Shipped {
    const key = `maven:${module.group}:${module.name}`;
    const override = this.override(key);
    const license = override?.license ?? spdxOfPom(module.licenses);
    if (license === null) this.problems.push(`${key}: its POM declares no license we can read`);
    const text =
      override !== undefined
        ? this.readText(override.text)
        : license === 'Apache-2.0'
          ? this.readText('Apache-2.0.txt')
          : '';
    return {
      key,
      name: `${module.group}:${module.name}`,
      version: module.version,
      license: license ?? 'UNKNOWN',
      text,
    };
  }

  // Source map paths are absolute, or relative to the project with or without a leading slash.
  private inRoot(source: string): string {
    return source.startsWith(this.root) ? source : path.join(this.root, source);
  }

  // A file of the app, or a folder of it that a require.context module stands for, such as Expo
  // Router's `/src/app?ctx=<hash>`.
  private ownFile(source: string): boolean {
    if (/(^|\/)node_modules\//.test(source)) return false;
    const absolute = this.inRoot(source.replace(/\?ctx=[0-9a-f]+$/, ''));
    return !path.relative(this.root, absolute).startsWith('..') && fs.existsSync(absolute);
  }

  // flust's own native modules are not third-party code.
  private ownModule(dir: string): boolean {
    return !path.relative(path.join(this.root, 'modules'), dir).startsWith('..');
  }

  private inNodeModules(file: string): boolean {
    return file.split(path.sep).includes('node_modules');
  }

  // Library projects, the Maven modules Expo publishes inside its packages and the pods of its
  // packages come from the npm package around them.
  private packageAround(start: string, origin = 'APK'): Shipped[] {
    let current = fs.realpathSync(start);
    while (!fs.existsSync(path.join(current, 'package.json'))) {
      const parent = path.dirname(current);
      if (parent === current) {
        this.problems.push(`${start}: native code outside any npm package`);
        return [];
      }
      current = parent;
    }
    return this.npm(current, origin);
  }

  // The components that the native libraries, notice files or pods of the build hold. Each one the
  // build holds must be listed, each one listed must be in the build, and each component must be
  // held by one of them.
  private components(
    components: Components,
    { config, build, kinds }: Holdings,
    known: Map<string, Shipped>,
    podVersions: ReadonlyMap<string, string>,
  ): Shipped[] {
    const used = new Set<string>();
    for (const { kind, found, listed } of kinds) {
      for (const file of found) {
        const holds = listed[file];
        if (holds === undefined) {
          this.problems.push(`${file}: ${kind} missing from ${config}`);
          continue;
        }
        for (const key of holds) {
          if (key.startsWith('native:')) used.add(key.slice('native:'.length));
          else if (!known.has(key))
            this.problems.push(`${file}: holds ${key}, which the ${build} does not ship`);
        }
      }
      for (const file of Object.keys(listed)) {
        if (!found.includes(file))
          this.problems.push(`${file}: ${kind} listed but not in the ${build}`);
      }
    }
    for (const name of Object.keys(components)) {
      if (!used.has(name)) this.problems.push(`native:${name}: nothing in the ${build} holds it`);
    }
    return [...used].sort().flatMap((name) => {
      const component = components[name];
      if (component === undefined) {
        this.problems.push(`native:${name}: missing from the components of ${config}`);
        return [];
      }
      return [
        {
          key: `native:${name}`,
          name: component.name,
          version: this.componentVersion(name, component.version, known, podVersions),
          license: component.license,
          text: this.componentText(component.text),
        },
      ];
    });
  }

  private componentVersion(
    name: string,
    version: Components[string]['version'],
    known: Map<string, Shipped>,
    podVersions: ReadonlyMap<string, string>,
  ): string {
    if ('of' in version) {
      const pod = /^pod:(.+)$/.exec(version.of)?.[1];
      if (pod !== undefined) {
        const found = podVersions.get(pod);
        if (found === undefined) this.problems.push(`native:${name}: ${version.of} is not shipped`);
        return found === undefined ? '' : `${pod} ${found}`;
      }
      const host = known.get(version.of);
      if (host === undefined) this.problems.push(`native:${name}: ${version.of} is not shipped`);
      return host === undefined ? '' : `${host.name} ${host.version}`;
    }
    if ('pod' in version) {
      const found = podVersions.get(version.pod);
      if (found === undefined) {
        this.problems.push(`native:${name}: the pod ${version.pod} is not in the Podfile.lock`);
      }
      return found ?? '';
    }
    const source = fs.readFileSync(path.join(this.root, version.file), 'utf8');
    const found = new RegExp(version.pattern, 'm').exec(source)?.[1];
    if (found === undefined) this.problems.push(`native:${name}: no version in ${version.file}`);
    return found ?? '';
  }
}
