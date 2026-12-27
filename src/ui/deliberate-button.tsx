import type { ComponentProps } from 'react';

import { Button } from '@/ui/button';
import { useDeliberate } from '@/ui/use-deliberate';

// A button that repeated taps never go through (useDeliberate).
export function DeliberateButton({ onPress, ...props }: ComponentProps<typeof Button>) {
  return <Button {...props} onPress={useDeliberate(onPress)} />;
}
