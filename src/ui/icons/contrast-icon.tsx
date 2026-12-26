import { Circle, Path } from 'react-native-svg';

import { LineIcon, type IconProps } from './line-icon';

// A disc, half light and half dark.
export function ContrastIcon(props: IconProps) {
  return (
    <LineIcon {...props}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 3a9 9 0 0 1 0 18z" fill={props.color} />
    </LineIcon>
  );
}
