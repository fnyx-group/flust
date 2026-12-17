// The pods that pod install linked into the iOS app, from its Podfile.lock: each pod once, without
// its subspecs, with its version and where CocoaPods took it from.

export type PodSource =
  // A folder whose podspec is used in place, such as a package of node_modules.
  | { readonly path: string }
  // A podspec file whose sources CocoaPods downloads into the Pods folder.
  | { readonly podspec: string }
  // A spec repository, such as trunk.
  | { readonly repository: true };

export type LockedPod = {
  readonly name: string;
  readonly version: string;
  readonly source: PodSource;
};

// `  - Name (1.0.0)` or `  - "Name/Subspec (1.0.0)":` at the top level of PODS. The dependencies
// under each pod are indented further.
const POD = /^ {2}- "?([^\s"(]+) \(([^)]+)\)"?:?$/;
const SECTION = /^([A-Z][A-Z ]+):$/;
// `  Name:` then `    :path: "../node_modules/x/ios"` in EXTERNAL SOURCES.
const EXTERNAL_POD = /^ {2}"?([^\s":]+)"?:$/;
const EXTERNAL_SOURCE = /^ {4}:(path|podspec): "?([^"]+?)"?$/;

export function parsePodfileLock(text: string): LockedPod[] {
  const versions = new Map<string, string>();
  const external = new Map<string, PodSource>();
  let section = '';
  let externalPod: string | undefined;
  for (const line of text.split('\n')) {
    const heading = SECTION.exec(line);
    if (heading !== null) {
      section = heading[1] ?? '';
      continue;
    }
    if (section === 'PODS') {
      const pod = POD.exec(line);
      if (pod === null) continue;
      const name = (pod[1] ?? '').split('/')[0] ?? '';
      const version = pod[2] ?? '';
      const known = versions.get(name);
      if (known !== undefined && known !== version) {
        throw new Error(`${name}: two versions in the Podfile.lock, ${known} and ${version}`);
      }
      versions.set(name, version);
    } else if (section === 'EXTERNAL SOURCES') {
      const pod = EXTERNAL_POD.exec(line);
      if (pod !== null) {
        externalPod = pod[1];
        continue;
      }
      const source = EXTERNAL_SOURCE.exec(line);
      if (source !== null && externalPod !== undefined) {
        const location = source[2] ?? '';
        external.set(
          externalPod,
          source[1] === 'path' ? { path: location } : { podspec: location },
        );
      }
    }
  }
  if (versions.size === 0) throw new Error('No pod in the Podfile.lock: it has no PODS section.');
  return [...versions]
    .map(([name, version]) => ({
      name,
      version,
      source: external.get(name) ?? ({ repository: true } as const),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
