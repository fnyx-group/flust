import {
  AndroidConfig,
  withAndroidColorsNight,
  withAndroidStyles,
  type ConfigPlugin,
} from 'expo/config-plugins';

type Resources = AndroidConfig.Resources.ResourceXML;

const { assignColorValue } = AndroidConfig.Colors;
const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;

// The color that expo-system-ui gives the window from android.backgroundColor, light only.
const WINDOW_BACKGROUND = 'activityBackground';
const SPLASH_THEME = { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' };

export function setNightBackground(colors: Resources, value: string): Resources {
  return assignColorValue(colors, { name: WINDOW_BACKGROUND, value });
}

// Dark icons in the status bar over a light window, until JavaScript sets them. Both themes have
// a light and a dark version, which isLightTheme tells apart.
export function setStatusBarIcons(styles: Resources): Resources {
  return [getAppThemeGroup(), SPLASH_THEME].reduce(
    (current, parent) =>
      assignStylesValue(current, {
        add: true,
        parent,
        name: 'android:windowLightStatusBar',
        value: '?attr/isLightTheme',
      }),
    styles,
  );
}

// What Android draws before the first screen of flust, and behind it, when the phone is dark
// (docs/decisions/0064-light-and-dark-themes.md).
export const withAndroidNightWindow: ConfigPlugin<{ background: string }> = (
  config,
  { background },
) =>
  withAndroidStyles(
    withAndroidColorsNight(config, (mod) => {
      mod.modResults = setNightBackground(mod.modResults, background);
      return mod;
    }),
    (mod) => {
      mod.modResults = setStatusBarIcons(mod.modResults);
      return mod;
    },
  );
