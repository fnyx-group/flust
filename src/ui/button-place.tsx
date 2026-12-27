import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/button';

// The empty place of a button that the screen before or after this one has there, as high as that
// button at any text size: it is that button, invisible and disabled. Taps that go on there do nothing.
export function ButtonPlace({
  label,
  variant,
}: Pick<ComponentProps<typeof Button>, 'label' | 'variant'>) {
  return (
    <View
      style={styles.place}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Button variant={variant} label={label} disabled onPress={() => undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    opacity: 0,
  },
});
