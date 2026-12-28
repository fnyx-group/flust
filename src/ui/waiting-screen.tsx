import { StyleSheet, View } from 'react-native';

import { AppIcon } from '@/ui/brand/app-icon';
import { InPlace } from '@/ui/in-place';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing } from '@/ui/theme';
import { Title } from '@/ui/title';

// While the data goes or comes back, so that the screen is never blank meanwhile. Still: nothing says
// how long it takes.
export function WaitingScreen({ title }: { title: string }) {
  return (
    <Screen bottomInset>
      <ScrollView contentContainerStyle={styles.content} alwaysBounceVertical={false}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <AppIcon size={MARK} />
        </View>
        <InPlace>
          <Title type="screenTitle" centered>
            {title}
          </Title>
        </InPlace>
      </ScrollView>
    </Screen>
  );
}

const MARK = 62;

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
  },
});
