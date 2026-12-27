import { DeviceEventEmitter, type Appearance, type ColorSchemeName } from 'react-native';

type ColorSchemeOverride = Parameters<typeof Appearance.setColorScheme>[0];

// The theme of the phone, under React Native's own Appearance module. As on Android and iOS, a
// theme that flust asks for hides the phone's, and React Native hears of a change a moment later.
let phone: ColorSchemeName = 'dark';
let asked: ColorSchemeOverride = 'auto';
let requests: ColorSchemeOverride[] = [];
// The last theme sent to JavaScript, which the native module never sends twice in a row.
let sent: ColorSchemeName = 'dark';
let activity = true;

const shown = (): ColorSchemeName => (asked === 'light' || asked === 'dark' ? asked : phone);

// Only an activity hears of a change.
function follow(): void {
  if (!activity || shown() === sent) return;
  sent = shown();
  DeviceEventEmitter.emit('appearanceChanged', { colorScheme: sent });
}

export const fakePhoneTheme = {
  // What flust asked the system for, in order.
  requests: () => requests,
  asked: () => asked,
  // The phone changes its theme, by hand or at sunset.
  change(theme: ColorSchemeName) {
    phone = theme;
    follow();
  },
  // Another run of flust, or a new activity: the system has forgotten what was asked.
  forget() {
    asked = 'auto';
    requests = [];
    follow();
  },
  // flust is swiped away on Android while the filter's service keeps its JavaScript.
  swipeAway() {
    activity = false;
  },
  // A new activity on that JavaScript. PhoneTheme.kt compares the theme before the root is drawn.
  reopen() {
    activity = true;
    fakePhoneTheme.forget();
  },
};

export const nativeAppearance = {
  getColorScheme: shown,
  setColorScheme(theme: ColorSchemeOverride) {
    const before = shown();
    asked = theme;
    requests.push(theme);
    // The activity only hears of it when what it shows changes.
    if (shown() !== before) void Promise.resolve().then(follow);
  },
  addListener: () => undefined,
  removeListeners: () => undefined,
};
