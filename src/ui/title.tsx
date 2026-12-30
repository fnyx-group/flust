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
  // What a screen reader says, when it needs more than the words of the title.
  spoken?: string;
  // Whether it is read as it comes in the place of another one (src/ui/in-place.tsx).
  announced?: boolean;
};

const OF_SCREENS: readonly TitleType[] = ['screenTitle', 'welcomeTitle'];

// The title of a screen, of a sheet or of an empty list.
export function Title({
  children,
  type,
  centered = false,
  beside = 0,
  spoken = children,
  announced = OF_SCREENS.includes(type),
}: TitleProps) {
  const styles = useStyles();
  const scale = useTitleScale(children, type, beside);
  useAnnounceInPlace(spoken, announced);
  return (
    <Text
      accessibilityRole="header"
      // The sentence of the translation, without the hyphens changed below.
      accessibilityLabel={spoken}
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
