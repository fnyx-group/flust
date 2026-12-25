import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button } from '@/ui/button';
import { MessageScreen } from '@/ui/message-screen';

type Host = ReturnType<typeof screen.getByText>;

function scrolls(element: Host): boolean {
  for (let host: Host | null = element; host !== null; host = host.parent) {
    if (host.type === 'RCTScrollView') return true;
  }
  return false;
}

// With large text on a small phone, the text would go behind the buttons.
it('scrolls its text, above buttons that stay', async () => {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 400, height: 800 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <MessageScreen
        title="Title"
        paragraphs={['First', 'Second']}
        notice="Notice"
        actions={<Button label="Action" onPress={() => undefined} />}
      />
    </SafeAreaProvider>,
  );
  for (const text of ['Title', 'First', 'Second']) {
    expect(scrolls(screen.getByText(text))).toBe(true);
  }
  for (const text of ['Notice', 'Action']) expect(scrolls(screen.getByText(text))).toBe(false);
});
