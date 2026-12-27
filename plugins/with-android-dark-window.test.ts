import { setBarIcons } from './with-android-dark-window';

const styles = () => ({
  resources: {
    style: [
      { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [] },
      { $: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' }, item: [] },
    ],
  },
});

it('gives the splash white icons, then the status bar those of the theme shown, once', () => {
  const [app, splash, ...others] = setBarIcons(setBarIcons(styles())).resources.style ?? [];
  expect(app?.item).toEqual([
    { $: { name: 'android:windowLightStatusBar' }, _: '?attr/isLightTheme' },
  ]);
  expect(splash?.item).toEqual([
    { $: { name: 'android:windowLightStatusBar' }, _: 'false' },
    { $: { name: 'android:windowLightNavigationBar' }, _: 'false' },
  ]);
  expect(others).toEqual([]);
});
