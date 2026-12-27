import { View, type ViewProps } from 'react-native';

// For a view that has a radius all the time, and a background or a border only at times, such as the
// days of a calendar. React Native makes no native view for one that draws nothing. When its
// background comes, Android then creates it from the props of that change alone, without the radius,
// and it is square (`getProps` in FabricMountingManager.cpp, React Native 0.88). This one always has
// its native view.
export function KeptView(props: ViewProps) {
  return <View {...props} collapsable={false} />;
}
