import { Component } from 'react';

import { veilNames } from '@/ui/wave-shade';

const drawn = new Map<string, string>();
let drawings = 0;
// The back veil of each wave on the screen, in the order in which they came.
const waves = new Map<object, string>();

// Reanimated gives the paths to the views past React, so nothing of them shows in the rendered tree.
class MovingPath extends Component<{ d?: string; fill?: string }> {
  private keep(path: string | undefined) {
    if (this.props.fill === undefined || path === undefined) return;
    drawn.set(this.props.fill, path);
    if (this.props.fill === `url(#${veilNames[0]})`) waves.set(this, path);
  }
  override componentDidMount() {
    this.keep(this.props.d);
  }
  // Its version for the tests hands every prop over as a style.
  setNativeProps({ style }: { style?: { d?: string } }) {
    if (this.props.fill === `url(#${veilNames[0]})`) drawings += 1;
    this.keep(style?.d);
  }
  override componentWillUnmount() {
    if (this.props.fill !== undefined) drawn.delete(this.props.fill);
    waves.delete(this);
  }
  override render() {
    return null;
  }
}

// For jest.mock('react-native-svg'), in a test with a single wave.
export function svgWithMovingVeils() {
  return {
    __esModule: true,
    ...jest.requireActual<typeof import('react-native-svg')>('react-native-svg'),
    Path: MovingPath,
  };
}

// The path of each veil as it is drawn now, from the back to the front.
export function movingVeils(): string[] {
  return veilNames.map((name) => {
    const path = drawn.get(`url(#${name})`);
    if (path === undefined) throw new Error('No wave moves on this screen.');
    return path;
  });
}

// The back veil of each wave as it is drawn now, for a screen with several.
export function backVeils(): string[] {
  return [...waves.values()];
}

// How many times the wave was drawn again, in the whole test file.
export function drawingsOfVeils(): number {
  return drawings;
}
