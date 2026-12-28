import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { ScrollView, SectionList } from '@/ui/scroll-view';

// The content goes to the edge of the scroll, so a bar would be drawn over the end of the texts.
it.each<[string, ReactElement]>([
  [
    'scroll',
    <ScrollView key="scroll">
      <Text>One</Text>
    </ScrollView>,
  ],
  [
    'list',
    <SectionList
      key="list"
      sections={[{ data: ['One'] }]}
      renderItem={({ item }) => <Text>{item}</Text>}
    />,
  ],
])('draws no bar over a %s', async (_, element) => {
  const { container } = await render(element);
  const scrolls = container.queryAll(({ type }) => type === 'RCTScrollView');
  expect(scrolls).toHaveLength(1);
  expect(scrolls[0]).toHaveProp('showsVerticalScrollIndicator', false);
  expect(scrolls[0]).toHaveProp('showsHorizontalScrollIndicator', false);
});
