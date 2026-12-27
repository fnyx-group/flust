import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ChoiceField } from '@/ui/choice';
import { KeyboardScreen, useFollowedScroll } from '@/ui/keyboard-screen';
import { TextField } from '@/ui/text-field';
import { fakePlaces, scrollOf, writeIn } from '@test/fakes/fake-places';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};
const onBlur = jest.fn();
const nothing = () => undefined;

const fields = {
  ChoiceField: (
    <ChoiceField
      label="Mine"
      value="A walk"
      maxLength={100}
      checked
      onChangeText={nothing}
      onBlur={onBlur}
    />
  ),
  TextField: <TextField accessibilityLabel="Mine" value="A walk" multiline onBlur={onBlur} />,
};

function Followed({ field }: { field: keyof typeof fields }) {
  const follow = useFollowedScroll(true);
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <KeyboardScreen follow={follow} header={null} footer={null}>
        {fields[field]}
      </KeyboardScreen>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  onBlur.mockClear();
});
afterEach(() => jest.useRealTimers());

it.each(['ChoiceField', 'TextField'] as const)(
  'follows the end of a %s until it is left, and says that it is',
  async (name) => {
    const { scrollTo, shown } = fakePlaces({ y: 700, height: 59 });
    await render(<Followed field={name} />);
    const field = screen.getByLabelText('Mine');
    await writeIn(field, 6);
    await act(async () => jest.advanceTimersByTimeAsync(500));
    expect(scrollTo).toHaveBeenLastCalledWith(shown);
    expect(onBlur).not.toHaveBeenCalled();

    scrollTo.mockClear();
    await fireEvent(field, 'blur', { nativeEvent: {} });
    expect(onBlur).toHaveBeenCalledTimes(1);
    await fireEvent(scrollOf(field), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 280, height: 200 } },
    });
    expect(scrollTo).not.toHaveBeenCalled();
  },
);
