import { createContext } from 'react';

// Asks for the system bars of a dark or a light screen, and gives the function that lets them go.
// Without the app's theme above, as in a test of one screen, there are no bars to change.
type HoldBars = (dark: boolean) => () => void;

export const SystemBarsContext = createContext<HoldBars>(() => () => undefined);
