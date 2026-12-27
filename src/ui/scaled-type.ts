import type { TextStyle } from 'react-native';

type Type = Pick<TextStyle, 'fontFamily' | 'fontVariant'> & {
  readonly fontSize: number;
  readonly lineHeight?: number;
  readonly letterSpacing?: number;
};

// React Native does not grow the letter spacing with the letters: iOS keeps it as it is, and
// Android grows it with the system text size even past maxFontSizeMultiplier, and more than the
// letters where it grows large text less than small text (Android 14). Tightly spaced text would
// then touch at large sizes. Such a text turns allowFontScaling off and grows here instead, all of
// it by the same scale.
export function scaledType<T extends Type>(type: T, scale: number) {
  const { fontSize, lineHeight, letterSpacing } = type;
  return {
    ...type,
    fontSize: fontSize * scale,
    ...(lineHeight !== undefined && { lineHeight: lineHeight * scale }),
    ...(letterSpacing !== undefined && { letterSpacing: letterSpacing * scale }),
  };
}
