import { screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

type Drawn = ReturnType<typeof screen.toJSON>;
type Host = Exclude<Drawn, null | readonly unknown[]>;

// The views on screen that have a radius but no native view for now, as ViewShadowNode.cpp decides:
// a background or a border that comes later would be square on Android (src/ui/kept-view.tsx).
export function roundViewsNotKept(): ViewStyle[] {
  const drawn: Drawn = screen.toJSON();
  if (drawn === null) return [];
  return (Array.isArray(drawn) ? drawn : [drawn]).flatMap((host: Host) => notKeptIn(host));
}

function notKeptIn(host: Host): ViewStyle[] {
  const { style, collapsable, accessible } = host.props as {
    style?: ViewStyle;
    collapsable?: boolean;
    accessible?: boolean;
  };
  const flat = StyleSheet.flatten(style) ?? {};
  const has = (name: RegExp, zero?: number) =>
    Object.entries(flat).some(
      ([key, value]) => name.test(key) && value !== undefined && value !== zero,
    );
  const kept =
    collapsable === false ||
    accessible === true ||
    flat.pointerEvents === 'none' ||
    has(/^(backgroundColor|border\w*Width)$/);
  const inside = (host.children ?? []).flatMap((child) =>
    typeof child === 'string' ? [] : notKeptIn(child),
  );
  return host.type === 'View' && has(/^border\w*Radius$/, 0) && !kept ? [flat, ...inside] : inside;
}
