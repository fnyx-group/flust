import { Text } from 'react-native';

import { accentedText, plainText } from '@/ui/accent';
import { scaledType } from '@/ui/scaled-type';
import { accentRoom, accentType, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { keepsAccentWhole } from '@/ui/title-fit';
import { useTitleScale, type TitleType } from '@/ui/use-title-scale';

type TitleProps = {
  // Can mark one part for the italic accent: "Laisse passer <i>la vague.</i>".
  children: string;
  type: TitleType;
  centered?: boolean;
  // The width that something else takes on the same line, its gap included.
  beside?: number;
};

// The title of a screen, of a sheet or of an empty list. The italic part is a text
// inside the text, so the title is one sentence for screen readers and for Maestro.
export function Title({ children, type, centered = false, beside = 0 }: TitleProps) {
  const styles = useStyles();
  const base = typography[type];
  const { room, scale } = useTitleScale(children, type, beside);
  const size = base.fontSize * scale;
  const { before, accent, after } = accentedText(children);
  // The font has no narrow no-break space (U+202F): its no-break space is as thin.
  const joined = keepsAccentWhole(accent, size, room) ? /[ \u202f]/g : /\u202f/g;
  return (
    <Text
      accessibilityRole="header"
      // The sentence of the translation, without the spaces changed below.
      accessibilityLabel={plainText(children)}
      allowFontScaling={false}
      style={[
        styles.title,
        scaledType(base, scale),
        {
          paddingTop: size * accentRoom.top,
          paddingBottom: size * accentRoom.bottom,
          paddingLeft: size * accentRoom.left,
          marginLeft: -size * accentRoom.left,
          paddingRight: size * accentRoom.right,
          marginRight: -size * accentRoom.right,
        },
        centered && styles.centered,
      ]}
    >
      {before}
      {accent !== '' && (
        <Text
          allowFontScaling={false}
          style={{
            fontFamily: accentType.fontFamily,
            fontSize: size * accentType.scale,
            letterSpacing: size * accentType.scale * accentType.tracking,
          }}
        >
          {accent.replace(joined, '\u00a0')}
        </Text>
      )}
      {after}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  title: {
    // Android cuts a text at its own edges by default, and the italic goes past them.
    overflow: 'visible',
    color: colors.text,
  },
  centered: {
    textAlign: 'center',
  },
}));
