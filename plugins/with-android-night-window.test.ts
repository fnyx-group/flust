import { setNightBackground, setStatusBarIcons } from './with-android-night-window';

const styles = () => ({
  resources: {
    style: [
      { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [] },
      { $: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' }, item: [] },
    ],
  },
});
const icons = { $: { name: 'android:windowLightStatusBar' }, _: '?attr/isLightTheme' };

describe('night window', () => {
  it('gives the window its dark background, once', () => {
    const once = setNightBackground({ resources: {} }, '@color/first');
    expect(setNightBackground(once, '@color/second').resources.color).toEqual([
      { $: { name: 'activityBackground' }, _: '@color/second' },
    ]);
  });

  it('follows the theme for the icons of the status bar, during the splash and after it', () => {
    const [app, splash, ...others] =
      setStatusBarIcons(setStatusBarIcons(styles())).resources.style ?? [];
    expect(app?.item).toEqual([icons]);
    expect(splash?.item).toEqual([icons]);
    expect(others).toEqual([]);
  });
});
