import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { InPlace } from '@/ui/in-place';
import { OverlaysHiddenContext } from '@/ui/overlays';
import { ScreenTitle } from '@/ui/screen-title';
import { Title } from '@/ui/title';

let read: string[] = [];

beforeEach(() => {
  read = [];
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation((text, { queue }) => void read.push(`${text}${queue ? ', queued' : ''}`));
});
afterEach(() => jest.restoreAllMocks());

const titled = (title: string) => (
  <InPlace>
    <ScreenTitle key={title}>{title}</ScreenTitle>
  </InPlace>
);
const over = (element: ReactElement, locked: boolean) => (
  <OverlaysHiddenContext value={locked}>{element}</OverlaysHiddenContext>
);

// The first test of the file, since a launch has one first title.
it('leaves the first title of a launch to the system', async () => {
  const { rerender } = await render(titled('First'));
  expect(read).toEqual([]);
  await rerender(titled('Second'));
  expect(read).toEqual(['Second, queued']);
});

it.each(['android', 'ios'] as const)('reads each title that comes, once, on %s', async (os) => {
  jest.replaceProperty(Platform, 'OS', os);
  const { rerender } = await render(titled('First'));
  await rerender(titled('First'));
  await rerender(titled('Second'));
  await rerender(titled('First'));
  expect(read).toEqual(['First, queued', 'Second, queued', 'First, queued']);
});

it('reads nothing of a screen that opens, nor of a sheet', async () => {
  const { rerender } = await render(<ScreenTitle>Opened</ScreenTitle>);
  await rerender(
    <InPlace>
      <Title type="heading">Sheet</Title>
    </InPlace>,
  );
  expect(read).toEqual([]);
});

it('waits for the unlock', async () => {
  const { rerender } = await render(over(titled('Saved'), true));
  expect(read).toEqual([]);
  await rerender(over(titled('Saved'), false));
  await rerender(over(titled('Saved'), true));
  await rerender(over(titled('Saved'), false));
  expect(read).toEqual(['Saved, queued']);
});
