import type { Timestamp } from '@/domain/time';

// From the latest time chosen, which the screen that holds it knows: a day and an hour can both be
// tapped before the first one is drawn.
export type ChangeTime = (from: Timestamp) => Timestamp;
