import { AndroidConfig, withAndroidStyles, type ConfigPlugin } from 'expo/config-plugins';

type Resources = AndroidConfig.Resources.ResourceXML;

const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;

const SPLASH_THEME = { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' };
const DARK_STATUS_ICONS = 'android:windowLightStatusBar';
const DARK_NAVIGATION_ICONS = 'android:windowLightNavigationBar';

// Dark icons in both system bars during the splash, which is violet, where the themes of Android ask
// for white ones on a dark phone. From Android 13, the system chooses their shade itself, from the
// background of the splash. After it, Android 12 sets the bars again from the theme of the app, over
// what JavaScript asked for: the status bar then follows the theme that flust shows.
export function setBarIcons(styles: Resources): Resources {
  const values = [
    { parent: SPLASH_THEME, name: DARK_STATUS_ICONS, value: 'true' },
    { parent: SPLASH_THEME, name: DARK_NAVIGATION_ICONS, value: 'true' },
    { parent: getAppThemeGroup(), name: DARK_STATUS_ICONS, value: '?attr/isLightTheme' },
  ];
  return values.reduce(
    (current, item) => assignStylesValue(current, { add: true, ...item }),
    styles,
  );
}

// flust starts the same on every phone, since the theme is not known before storage opens: app.json
// has a violet splash over a dark window. The icons of the system bars go with the splash. From the
// first frame of the activity, modules/flust-privacy sets them
// (docs/decisions/0064-light-and-dark-themes.md).
export const withAndroidDarkWindow: ConfigPlugin = (config) =>
  withAndroidStyles(config, (mod) => {
    mod.modResults = setBarIcons(mod.modResults);
    return mod;
  });
