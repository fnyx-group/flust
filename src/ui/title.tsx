import { Text } from 'react-native';

import { useAnnounceInPlace } from '@/ui/in-place';
import { scaledType } from '@/ui/scaled-type';
import { typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useTitleScale, type TitleType } from '@/ui/use-title-scale';

type TitleProps = {
  children: string;
  type: TitleType;
  centered?: boolean;
  // The width that something else takes on the same line, its gap included.
  beside?: number;
};

const OF_SCREENS: readonly TitleType[] = ['screenTitle', 'welcomeTitle'];

// The title of a screen, of a sheet or of an empty list.
export function Title({ children, type, centered = false, beside = 0 }: TitleProps) {
  const styles = useStyles();
  const scale = useTitleScale(children, type, beside);
  useAnnounceInPlace(children, OF_SCREENS.includes(type));
  return (
    <Text
      accessibilityRole="header"
      // The sentence of the translation, without the hyphens changed below.
      accessibilityLabel={children}
      allowFontScaling={false}
      style={[styles.title, scaledType(typography[type], scale), centered && styles.centered]}
    >
      {/* A word is never cut after its hyphen, as in "est-ce". */}
      {children.replaceAll('-', '\u2011')}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  title: {
    color: colors.text,
  },
  centered: {
    textAlign: 'center',
  },
}));
