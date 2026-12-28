import { screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { sizes } from '@/ui/theme';

type Host = ReturnType<typeof screen.getByRole>;

const styleOf = (host: Host) => StyleSheet.flatten<ViewStyle>(host.props.style as ViewStyle) ?? {};

const SIDES = ['Left', 'Right', 'Top', 'Bottom'] as const;

function negativeMargin(style: ViewStyle): boolean {
  const { margin, marginHorizontal, marginVertical } = style;
  const sides = SIDES.map((side) => style[`margin${side}`]);
  return [margin, marginHorizontal, marginVertical, ...sides].some((value) => Number(value) < 0);
}

// The buttons on screen that hold an icon and no text, and whose touch target may be under 48 points.
// A scroll refuses the touches outside its bounds, so a hit slop does not count, and neither the
// button nor what is between it and its scroll may be moved out by a negative margin.
export function smallIconButtons(): { found: number; small: string[] } {
  const buttons = screen.getAllByRole('button').filter((button) => {
    const drawn = JSON.stringify(button.toJSON());
    return drawn.includes('bbWidth') && !drawn.includes('"type":"Text"');
  });
  const small = buttons.filter((button) => {
    const { width, height } = styleOf(button);
    if (!(Number(width) >= sizes.iconButton && Number(height) >= sizes.iconButton)) return true;
    for (
      let host: Host | null = button;
      host !== null && host.type !== 'RCTScrollView';
      host = host.parent
    ) {
      if (negativeMargin(styleOf(host))) return true;
    }
    return false;
  });
  return {
    found: buttons.length,
    small: small.map((button) => String(button.props.accessibilityLabel)),
  };
}
