import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

import { useLargeText } from '@/ui/use-large-text';

// Whether a screen with a field shows its cancel button. On a small screen, the keyboard and large
// text leave room for the field and one button only. The back button, which stays, does the same.
export function useRoomForCancel(): boolean {
  const large = useLargeText();
  const [keyboard, setKeyboard] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return !large || !keyboard;
}
