import fs from 'node:fs';
import path from 'node:path';

import packageJson from '../package.json';

const root = path.join(__dirname, '..');
const installed = path.join(root, 'node_modules', 'expo-secure-store');
const kotlin = path.join(installed, 'android/src/main/java/expo/modules/securestore');

function read(...parts: string[]): string {
  return fs.readFileSync(path.join(...parts), 'utf8');
}

// The body of a function of SecureStoreModule.kt, up to the closing brace at its own indent.
function body(name: string): string {
  const match = new RegExp(`^  private [^\\n]*fun [^\\n]*\\b${name}\\([^]*?^  }$`, 'm').exec(
    read(kotlin, 'SecureStoreModule.kt'),
  );
  if (match === null) throw new Error(`No ${name} in SecureStoreModule.kt`);
  return match[0];
}

// See docs/development/release.md#patched-expo-secure-store.
describe('the patched expo-secure-store', () => {
  it('is patched at the version installed', () => {
    const { version } = JSON.parse(read(installed, 'package.json')) as { version: string };

    expect(read(root, 'pnpm-workspace.yaml')).toContain(
      `  expo-secure-store@${version}: patches/expo-secure-store@${version}.patch\n`,
    );
  });

  // The package ships a prebuilt AAR, without the patch, which Gradle would use otherwise.
  it('is built from its patched sources', () => {
    expect(packageJson.expo.autolinking.android.buildFromSource).toContain('expo-secure-store');
  });

  it('deletes nothing when it reads', () => {
    for (const name of ['getItemImpl', 'readJSONEncodedItem']) {
      expect(body(name)).not.toMatch(
        /deleteItemImpl\(key|removeItem|removeKeyFromKeystore|\.remove\(/,
      );
    }
  });

  it('looks each key up through the patched lookup', () => {
    for (const name of ['getKeyEntry', 'getLegacyKeyEntry']) {
      expect(body(name)).toContain('keyExists(keystoreAlias)');
      expect(body(name)).not.toContain('containsAlias');
    }
    expect(body('keyExists')).toContain('hasKey(');
  });

  // Nothing runs these branches in a test: they need Android.
  it('takes a key called invalidated as lost only if it needs authentication', () => {
    expect(body('readJSONEncodedItem')).toMatch(
      /catch \(e: KeyPermanentlyInvalidatedException\) \{\s*\/\/[^\n]*\s*if \(!requireAuthentication\) \{\s*throw /,
    );
    expect(body('setItemImpl')).toContain(
      'if (!keyIsInvalidated && options.requireAuthentication) {',
    );
  });

  // patches/jvm-test runs both functions, not the module that calls them.
  it('replaces any other key only through the patched write, with nothing stored', () => {
    const write = body('setItemImpl');
    expect(write).toContain(
      'replacingUnusedKey(options.requireAuthentication, ::hasStoredItems) { newKey ->',
    );
    expect(write).toMatch(
      /= if \(newKey\) \{\s*\/\/[^\n]*\s*mAESEncryptor\.initializeKeyStoreEntry\(keyStore, options\)\s*\} else \{\s*getOrCreateKeyEntry\(/,
    );
    // The item is saved before the lock is released.
    expect(write).toMatch(/^ {6}replacingUnusedKey\([^]*?^ {8}saveEncryptedItem\([^]*?^ {6}\}$/m);
    expect(body('hasStoredItems')).toContain(
      'return getSharedPreferences().all.isNotEmpty() || !holdsNoItem(preferencesFile)',
    );
    expect(read(kotlin, 'SecureStoreModule.kt')).toContain(
      'get() = File(reactContext.dataDir, "shared_prefs/$SHARED_PREFERENCES_NAME.xml")',
    );
  });

  it('reads, writes and removes items only while their file can be read', () => {
    expect(body('getItemImpl')).toMatch(/: String\? \{\s*checkReadable\(\)/);
    expect(body('setItemImpl')).toMatch(/\{ newKey ->\s*checkReadable\(\)/);
    // The one place that can delete the file, when the deletion asks for it.
    expect(body('deleteItemImpl')).toMatch(
      /= writeLock\.withLock \{\s*checkReadable\(erase = options\.eraseUnreadable\)/,
    );
    expect(read(kotlin, 'SecureStoreOptions.kt')).toContain('var eraseUnreadable: Boolean = false');
    const check = body('checkReadable');
    expect(check).toContain('listIsEmpty = { getSharedPreferences().all.isEmpty() }');
    expect(check).toContain('Context.MODE_MULTI_PROCESS');
    expect(check).toContain(
      'erase = if (erase) ({ reactContext.deleteSharedPreferences(SHARED_PREFERENCES_NAME) }) else null',
    );
  });

  it('throws when an item does not reach the disk', () => {
    expect(body('saveEncryptedItem')).toMatch(
      /if \(!putOrRestore\(encryptedItemString, prefs\.getString\(key, null\)\) \{ prefs\.edit\(\)\.putString\(key, it\)\.commit\(\) \}\) \{\s*throw WriteException\(/,
    );
  });

  // R8 renames the code but keeps its texts, which tell the release check what is compiled in.
  it('holds the text that the release check looks for, and not the one it refuses', () => {
    const check = read(root, 'scripts/check-android-release.sh');
    const patched = /^secure_store_mark='(.+)'$/m.exec(check)?.[1] ?? 'no mark';
    const prebuilt = /^prebuilt_secure_store_mark='(.+)'$/m.exec(check)?.[1] ?? 'no mark';
    const patch = read(root, 'patches/expo-secure-store@58.0.4.patch');

    expect(read(kotlin, 'KeyLookup.kt')).toContain(`"${patched}"`);
    expect(read(kotlin, 'SecureStoreModule.kt')).not.toContain(prebuilt);
    // The patch removes it, so the package without the patch holds it.
    expect(patch.split('\n').some((line) => line.startsWith('-') && line.includes(prebuilt))).toBe(
      true,
    );
  });
});
