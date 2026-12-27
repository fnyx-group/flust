import { StyleSheet } from 'react-native';

import { DrawingRoom } from '@/ui/drawing-room';
import { FULL_RING } from '@/ui/loop';
import { LEAST_LOOP, LoopDrawing } from '@/ui/loop-room';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';
import { Title } from '@/ui/title';

// While the data goes or comes back, so that the screen is never blank meanwhile. Still: nothing says
// how long it takes.
export function WaitingScreen({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <Screen bottomInset>
      <ScrollView titled contentContainerStyle={styles.content} alwaysBounceVertical={false}>
        <DrawingRoom most={RING} least={LEAST_LOOP}>
          {(size) => <LoopDrawing loop={FULL_RING} color={colors.wave} size={size} />}
        </DrawingRoom>
        <Title type="screenTitle" centered>
          {title}
        </Title>
      </ScrollView>
    </Screen>
  );
}

const RING = 220;

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.xxl,
  },
});
