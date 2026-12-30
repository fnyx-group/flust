// react-native-gesture-handler reaches for the UI thread as it loads, which the tests do not have
// (test/worklets-resolver.js).
module.exports = { installUIRuntimeBindings: () => undefined };
