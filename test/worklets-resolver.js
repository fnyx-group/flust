// The tests have no UI thread: react-native-worklets and react-native-reanimated bring files that run
// the worklets on the JavaScript thread, on the timers of the tests. The resolvers they ship look for
// the name of the package anywhere in the path, which the folders of pnpm always have, so this one
// does the same from the package itself.
const REANIMATED_FILES = [
  'initializers',
  'mutables',
  'mappers',
  'ConfigHelper',
  'UpdateLayoutAnimations',
  'useAnimatedRef',
  'useAnimatedStyle',
  'WorkletEventHandler',
  'JSPropsUpdater',
  'updateProps',
  'util',
  'css/component/AnimatedComponent',
];

const isIn = (name, folder) =>
  folder
    .split(/node_modules[\\/]/)
    .at(-1)
    .startsWith(name);

function runsOnJavaScript(request, folder) {
  if (request.startsWith('react-native-worklets') || isIn('react-native-worklets', folder)) {
    return true;
  }
  return (
    request.startsWith('.') &&
    isIn('react-native-reanimated', folder) &&
    REANIMATED_FILES.some((file) => request.endsWith(`/${file}`))
  );
}

module.exports = (request, options) => {
  if (!runsOnJavaScript(request, options.basedir)) return options.defaultResolver(request, options);
  const extensions = options.extensions?.filter((extension) => !extension.includes('native'));
  return options.defaultResolver(request, { ...options, extensions });
};
