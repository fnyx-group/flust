import { Path } from 'react-native-svg';

import { LineIcon, type IconProps } from './line-icon';

export function ChartIcon(props: IconProps) {
  return (
    <LineIcon {...props}>
      <Path d="M4 20.5h16M7 17v-5M12 17V6.5M17 17v-8" />
    </LineIcon>
  );
}
