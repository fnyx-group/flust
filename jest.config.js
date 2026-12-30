const fs = require('node:fs');
const path = require('node:path');

// pnpm checks the Node version on install only. Under an older Node, the tests that open a
// database through node:sqlite fail one by one with 'database-unreadable', far from the cause.
const requiredNode = Number(/\d+/.exec(require('./package.json').engines.node)?.[0]);
if (Number(process.versions.node.split('.')[0]) < requiredNode) {
  throw new Error(
    `flust needs Node ${requiredNode} or later (package.json engines), found ${process.versions.node}: the tests use node:sqlite.`,
  );
}

const coveredFolders = ['src/domain', 'src/data'];
const threshold = { lines: 90, branches: 90 };

function isSource(file) {
  return /\.tsx?$/.test(file) && !/\.(test|d)\.tsx?$/.test(file);
}

function containsSource(folder) {
  const absolute = path.join(__dirname, folder);
  return fs.existsSync(absolute) && fs.readdirSync(absolute, { recursive: true }).some(isSource);
}

// Jest fails when a threshold path matches no file, so a folder gets its threshold once it has code.
const coverageThreshold = Object.fromEntries(
  coveredFolders.filter(containsSource).map((folder) => [`./${folder}/`, threshold]),
);

module.exports = {
  preset: 'jest-expo',
  // fast-check ships ES modules only, which Babel must turn into CommonJS for Jest.
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|react-navigation|@react-navigation/.*|standard-navigation|fast-check))',
  ],
  // lucide-react-native gives React Native .mjs files, which Jest cannot require. Only the tests read
  // the CommonJS files that the package ships next to them.
  moduleNameMapper: {
    '^lucide-react-native/icons/(.*)$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
    '/installUIRuntimeBindings$': '<rootDir>/test/no-ui-runtime.js',
  },
  // The worklets run on the JavaScript thread in the tests, as on the web: there is no native side.
  resolver: '<rootDir>/test/worklets-resolver.js',
  // The native side of the gestures, which their library stands in for.
  setupFiles: ['react-native-gesture-handler/jestSetup'],
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
  // The longest test, which opens every screen from the settings, takes seven seconds on a busy
  // machine, over the usual five. This leaves room for a busier one: a test cut short can make the
  // next ones of its file fail too.
  testTimeout: 120_000,
  // The native adapters only forward to Expo modules, which cannot run outside a device.
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!**/*.test.{ts,tsx}',
    '!**/*.d.ts',
    '!src/data/native/**',
  ],
  coverageThreshold,
};
