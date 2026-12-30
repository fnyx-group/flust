import { Component } from 'react';

let drawn: string | undefined;

// Reanimated gives the path to the view past React, so nothing of it shows in the rendered tree.
// What fills the shape under the lines moves too: only the lines have a stroke.
class MovingPath extends Component<{ d?: string; stroke?: string }> {
  override componentDidMount() {
    if (this.props.stroke !== undefined) drawn = this.props.d;
  }
  // Its version for the tests hands every prop over as a style.
  setNativeProps({ style }: { style?: { d?: string } }) {
    if (this.props.stroke !== undefined) drawn = style?.d ?? drawn;
  }
  override componentWillUnmount() {
    drawn = undefined;
  }
  override render() {
    return null;
  }
}

// For jest.mock('react-native-svg'), in a test with a single drawing that moves.
export function svgWithMovingPath() {
  return {
    __esModule: true,
    ...jest.requireActual<typeof import('react-native-svg')>('react-native-svg'),
    Path: MovingPath,
  };
}

// The path as it is drawn now.
export function movingPath(): string {
  if (drawn === undefined) throw new Error('No path moves on this screen.');
  return drawn;
}
