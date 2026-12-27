import { fireEvent, render, screen } from '@testing-library/react-native';

import { MoodPicker } from '@/features/check-in/mood-picker';
import '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const shown = (text: string) => screen.queryByText(text, { includeHiddenElements: true });

it('reads each face by its number, with none chosen at first', async () => {
  await render(<MoodPicker selected={null} onSelect={() => undefined} />);
  const faces = screen.getAllByRole('radio');
  expect(faces).toHaveLength(5);
  for (const face of faces) expect(face).not.toBeChecked();
  expect(screen.getByRole('radio', { name: '1 out of 5, Not good' })).toBeOnTheScreen();
  expect(shown('4 out of 5')).toBeNull();
});

it('gives the mood of the face that is pressed', async () => {
  const onSelect = jest.fn();
  await render(<MoodPicker selected={null} onSelect={onSelect} />);
  await fireEvent.press(screen.getByRole('radio', { name: '4 out of 5' }));
  expect(onSelect).toHaveBeenCalledWith(4);
});

it('says which face is chosen, and writes its number, so not only by a color', async () => {
  await render(<MoodPicker selected={4} onSelect={() => undefined} />);
  const checked = screen.getAllByRole('radio', { checked: true });
  expect(checked).toEqual([screen.getByRole('radio', { name: '4 out of 5' })]);
  expect(shown('4 out of 5')).toBeTruthy();
  // Screen readers have it from the face already.
  expect(screen.queryByText('4 out of 5')).toBeNull();
});
