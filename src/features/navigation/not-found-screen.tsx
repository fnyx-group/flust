import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useRouter } from '@/features/navigation/use-router';
import { Button } from '@/ui/button';
import { NextIcon, NoLinkIcon } from '@/ui/icons';
import { OPEN_RING } from '@/ui/loop';
import { LoopDrawing } from '@/ui/loop-room';
import { MessageScreen } from '@/ui/message-screen';
import { sizes } from '@/ui/theme';
import { PaleGround, useTheme } from '@/ui/theme-context';

export function NotFoundScreen() {
  return (
    <PaleGround>
      <NotFound />
    </PaleGround>
  );
}

function NotFound() {
  const { colors } = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <MessageScreen
      drawing={(size) => (
        <View>
          <LoopDrawing loop={OPEN_RING} color={colors.accentText} size={size} />
          <View style={styles.center}>
            <NoLinkIcon color={colors.text} size={sizes.stateIcon} />
          </View>
        </View>
      )}
      title={t('errors.notFound.title')}
      paragraphs={[t('errors.notFound.body')]}
      actions={
        <Button
          icon={NextIcon}
          label={t('errors.notFound.home')}
          onPress={() => router.dismissTo('/')}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
