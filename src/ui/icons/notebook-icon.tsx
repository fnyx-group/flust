import { Path } from 'react-native-svg';

import { LineIcon, type IconProps } from './line-icon';

export function NotebookIcon(props: IconProps) {
  return (
    <LineIcon {...props}>
      <Path d="M7 3.5h10A1.5 1.5 0 0 1 18.5 5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM8.5 3.5v17M15.5 3.5v17M11 8h2" />
    </LineIcon>
  );
}
