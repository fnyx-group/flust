import { Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Dimensions, StyleSheet, TextInput, type TextStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseNoteContent, type NoteDraft } from '@/domain/journal';
import { JournalScreen } from '@/features/journal/journal-screen';
import { NoteScreen } from '@/features/journal/note-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { fonts } from '@/ui/theme';
import { unwrap } from '@test/arbitraries';
import { pressAtOnce } from '@test/at-once';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The journal and the note, over the real database and navigation.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 0 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const NOW = Date.UTC(2026, 11, 18, 12);
const english = createI18n('en');
const lock = { locked: false } as LockApi;
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
let storage: Storage;

function textScale(fontScale: number) {
  const window = { width: 360, height: 780, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

const pass = (ms = 500) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

function Root() {
  return (
    <I18nextProvider i18n={english}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <Stack screenOptions={{ headerShown: false }} />
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
}

const Note = () => <NoteScreen idParam={useLocalSearchParams().id} />;

async function open(...notes: NoteDraft[]) {
  for (const note of notes) {
    unwrap(
      await storage.journal.create(
        { at: NOW, day: 20_805, offset: 0 },
        unwrap(parseNoteContent(note)),
      ),
    );
  }
  await renderRouter(
    { _layout: Root, journal: JournalScreen, note: Note },
    { initialUrl: '/journal' },
  );
  await pass();
}

async function press(name: string | RegExp) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await pass();
}

const styleOf = (element: { props: { style?: unknown } }): TextStyle =>
  StyleSheet.flatten(element.props.style as TextStyle | undefined) ?? {};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  textScale(1);
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(async () => {
  Dimensions.set(initial);
  jest.useRealTimers();
});

const walk = { title: 'A long walk', body: 'By the water, without my phone.' };
const row = 'Friday, Dec 18, A long walk, By the water, without my phone.';

describe('a note in the list', () => {
  it('is read with its date in words, and shows it in parts', async () => {
    await open(walk);
    expect(screen.getByRole('button', { name: row })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'This week' })).toBeOnTheScreen();
    for (const part of ['18', 'Dec']) expect(screen.getByText(part)).toBeOnTheScreen();
    expect(screen.queryByText('Fri')).toBeNull();
  });

  it('without a title shows its text alone, and is read the same', async () => {
    await open({ title: '', body: walk.body });
    const untitled = screen.getByRole('button', { name: `Friday, Dec 18, ${walk.body}` });
    const texts = within(untitled).getAllByText(/./);
    expect(texts.map((text) => text.props.children)).toEqual(['18', 'Dec', walk.body]);
  });

  it('has its date beside it, then over it with large text', async () => {
    const direction = () => styleOf(screen.getByRole('button', { name: row })).flexDirection;
    await open(walk);
    expect(direction()).toBe('row');
    await act(async () => textScale(2));
    expect(direction()).toBe('column');
  });
});

// The note at 320 by 711 with the largest text: 448 points for the scroll, and 168 with a keyboard.
describe('the line being written', () => {
  const scrollTo = jest.fn();
  beforeEach(() => {
    scrollTo.mockClear();
    const native = jest.requireMock<{ default: { prototype: object } }>(
      'react-native/Libraries/Components/ScrollView/ScrollView',
    );
    Object.assign(native.default.prototype, { scrollTo });
    Object.assign(TextInput.prototype, { setSelection: jest.fn() });
  });

  const layout = (y: number, height: number) => ({
    nativeEvent: { layout: { x: 0, y, width: 280, height } },
  });
  const cursor = (end: number) => ({ nativeEvent: { selection: { start: end, end } } });
  const title = () => screen.getByLabelText('Title, optional');
  const body = () => screen.getByLabelText('Note text');

  function scroll() {
    let host = body().parent;
    while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
    if (host === null) throw new Error('The text is not in a scroll.');
    return host;
  }

  async function openWalk() {
    await open(walk);
    await press(row);
    await fireEvent(scroll(), 'layout', layout(0, 448));
    await fireEvent(title(), 'layout', layout(90, 400));
    await fireEvent(body(), 'layout', layout(502, 900));
  }

  it.each([
    ['title', title, walk.title.length, 490],
    ['text', body, walk.body.length, 1402],
  ] as const)('stays above the keyboard at the end of the %s', async (_, field, length, bottom) => {
    await openWalk();
    await fireEvent(field(), 'focus', { nativeEvent: {} });
    await fireEvent(field(), 'selectionChange', cursor(length));
    await fireEvent(scroll(), 'layout', layout(0, 168));
    await pass();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: bottom - 168, animated: expect.any(Boolean) });
  });

  it('does not move for a tap elsewhere in a text left with the cursor at its end', async () => {
    await openWalk();
    await fireEvent(body(), 'focus', { nativeEvent: {} });
    await fireEvent(body(), 'selectionChange', cursor(walk.body.length));
    await pass();
    await fireEvent(body(), 'blur', { nativeEvent: {} });
    await fireEvent(scroll(), 'scroll', { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    scrollTo.mockClear();
    await fireEvent(body(), 'focus', { nativeEvent: {} });
    await fireEvent(scroll(), 'layout', layout(0, 168));
    await fireEvent(body(), 'selectionChange', cursor(3));
    await pass();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('is the starter that a prompt adds at the end, though iOS does not tell the cursor', async () => {
    await openWalk();
    await fireEvent(body(), 'focus', { nativeEvent: {} });
    await fireEvent(body(), 'selectionChange', cursor(3));
    await fireEvent(scroll(), 'layout', layout(0, 168));
    await pass();
    expect(scrollTo).not.toHaveBeenCalled();
    await press('What helped you today?');
    await fireEvent(body(), 'layout', layout(502, 1020));
    await pass();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1522 - 168, animated: expect.any(Boolean) });
  });
});

describe('the note screen', () => {
  it('writes the title in the font of the interface, and a pasted line break as a space', async () => {
    await open();
    await press('Write a note');
    const title = screen.getByLabelText('Title, optional');
    await fireEvent.changeText(title, 'A long\nwalk');
    expect(screen.getByDisplayValue('A long walk')).toBeOnTheScreen();
    expect(styleOf(title).fontFamily).toBe(fonts.bold);
    await fireEvent.changeText(screen.getByLabelText('Note text'), walk.body);
    await press('Save');
    expect(screen.getByRole('button', { name: row })).toBeOnTheScreen();
  });

  it('keeps every starter when they are tapped faster than the text is drawn', async () => {
    Object.assign(TextInput.prototype, { setSelection: jest.fn() });
    await open();
    await press('Write a note');
    const starter = (name: string) => screen.getByRole('button', { name });
    await pressAtOnce(starter('What helped you today?'), starter('Tomorrow, I...'));
    await pass();
    expect(screen.getByLabelText('Note text')).toHaveDisplayValue(
      'What helped was\n\nTomorrow, I ',
    );
  });

  it('saves the last starter when "Save" comes before it is drawn', async () => {
    Object.assign(TextInput.prototype, { setSelection: jest.fn() });
    await open();
    await press('Write a note');
    await fireEvent.changeText(screen.getByLabelText('Note text'), walk.body);
    await pressAtOnce(
      screen.getByRole('button', { name: 'What helped you today?' }),
      screen.getByRole('button', { name: 'Save' }),
    );
    await pass();
    expect(screen.getByRole('button', { name: /What helped was/ })).toBeOnTheScreen();
  });

  it('keeps the size of the title while it is written', async () => {
    await open(walk);
    await press(row);
    const title = screen.getByLabelText('Title, optional');
    const { fontSize } = styleOf(title);
    await fireEvent.changeText(title, 'A longer walk than the one before, to the sea and back');
    expect(screen.getByDisplayValue(/to the sea and back/)).toBeOnTheScreen();
    expect(styleOf(title).fontSize).toBe(fontSize);
  });

  it('goes to the text with the return key of the title, or a tap in the free space', async () => {
    const field = TextInput.prototype as { focus: () => void };
    const focus = jest.spyOn(field, 'focus').mockClear();
    // The usual stand-in for a field has no selection.
    const setSelection = jest.fn();
    Object.assign(field, { setSelection });
    const labels = () =>
      focus.mock.contexts.map(
        (input) => (input as { props: { accessibilityLabel?: string } }).props.accessibilityLabel,
      );
    await open();
    await press('Write a note');
    await fireEvent(screen.getByLabelText('Title, optional'), 'submitEditing', { nativeEvent: {} });
    expect(labels()).toEqual(['Note text']);
    const body = screen.getByLabelText('Note text');
    const around = body.parent?.children ?? [];
    const below = around[around.indexOf(body) + 1];
    if (below === undefined || typeof below === 'string') throw new Error('No free space.');
    await fireEvent.changeText(body, 'A few words');
    await fireEvent.press(below);
    expect(labels()).toEqual(['Note text', 'Note text']);
    expect(setSelection).toHaveBeenCalledWith(11, 11);
    expect(below.props.focusable).toBe(false);
  });

  it('keeps the delete row of a saved note while writing', async () => {
    await open(walk);
    await press(row);
    await fireEvent(screen.getByLabelText('Note text'), 'focus', { nativeEvent: {} });
    expect(screen.getByRole('button', { name: 'Delete note' })).toBeEnabled();
  });

  it('cannot delete a note that is being saved', async () => {
    await open(walk);
    await press(row);
    await fireEvent.changeText(screen.getByLabelText('Note text'), 'Another text');
    let finish = () => undefined as void;
    const { update } = storage.journal;
    jest.spyOn(storage.journal, 'update').mockImplementation(async (...change) => {
      await new Promise<void>((resolve) => (finish = resolve));
      return update(...change);
    });
    await press('Save');
    const deleteRow = screen.getByRole('button', { name: 'Delete note' });
    expect(deleteRow).toBeDisabled();
    await fireEvent.press(deleteRow);
    expect(screen.queryByText('Delete this note?')).toBeNull();
    finish();
    await pass();
    const edited = 'Friday, Dec 18, A long walk, Another text';
    expect(screen.getByRole('button', { name: edited })).toBeOnTheScreen();
  });

  it('asks before it deletes a note, then shows the empty journal', async () => {
    await open(walk);
    await press(row);
    await press('Delete note');
    expect(screen.getByText('Delete this note?')).toBeOnTheScreen();
    await press('Delete');
    expect(screen.getByRole('header', { name: 'No notes' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Write a note' })).toBeOnTheScreen();
    expect(unwrap(await storage.journal.list())).toEqual([]);
  });

  it('asks before it drops what was written', async () => {
    await open();
    await press('Write a note');
    await fireEvent.changeText(screen.getByLabelText('Note text'), 'A few words');
    await press('Close');
    expect(screen.getByText('Leave without saving?')).toBeOnTheScreen();
    await press('Keep writing');
    expect(screen.getByDisplayValue('A few words')).toBeOnTheScreen();
  });
});
