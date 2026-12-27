import { render, screen } from '@testing-library/react-native';
import { Appearance, Text } from 'react-native';

import { AppTheme } from '@/features/appearance/app-theme';
import { themes } from '@/ui/palettes';
import { useTheme } from '@/ui/theme-context';

jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: null }));

function Probe() {
  return <Text testID="app">{useTheme().colors.background}</Text>;
}

// Alone in its file: nothing has given a theme to the module that holds it, as in a new process. The
// phone is light, as the preset of React Native always says.
it('starts dark on a light phone, and asks the system for nothing', async () => {
  const ask = jest.spyOn(Appearance, 'setColorScheme');
  await render(
    <AppTheme>
      <Probe />
    </AppTheme>,
  );
  expect(screen.getByTestId('app')).toHaveTextContent(themes.dark.colors.background);
  expect(ask).not.toHaveBeenCalled();
});
