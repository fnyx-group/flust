import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, useWindowDimensions, type ColorValue } from 'react-native';

import { scaledType } from '@/ui/scaled-type';
import { tabLabelScale } from '@/ui/tab-label-scale';
import { fonts, typography } from '@/ui/theme';

// The tab bar keeps its height, so labels grow only so far; on iOS, a long press shows the label
// large, through the large content viewer.
type TabLabelProps = { focused: boolean; color: ColorValue; children: string };

export function TabLabel({ focused, color, children }: TabLabelProps) {
  const { t } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const labels = [t('tabs.home'), t('tabs.journal'), t('tabs.journey'), t('tabs.settings')];
  return (
    <Text
      allowFontScaling={false}
      style={[
        scaledType(typography.tabLabel, tabLabelScale(labels, width, fontScale)),
        styles.label,
        focused && styles.focused,
        { color },
      ]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    textAlign: 'center',
  },
  focused: {
    fontFamily: fonts.semiBold,
  },
});
