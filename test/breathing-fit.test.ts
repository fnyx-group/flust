import {
  diskSize,
  FLOWER_CLOSED,
  FLOWER_PATH,
  flowerSize,
} from '@/features/emergency/breathing-drawing';
import { createI18n } from '@/lib/i18n';
import { maxFontScale, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const { breathingPhase, breathingCount } = typography;

// How wide a disk is at a distance above its center.
const chord = (disk: number, above: number) => 2 * Math.sqrt((disk / 2) ** 2 - above ** 2);

it.each(['fr', 'en'] as const)(
  'keeps the phase and the seconds inside the disk in %s',
  (language) => {
    const { t } = createI18n(language);
    for (const scale of [1, 1.3, maxFontScale.breathingPhase]) {
      const disk = diskSize(scale);
      const phaseHeight = breathingPhase.lineHeight * scale;
      const top = (phaseHeight + breathingCount.lineHeight) / 2;
      for (const phase of ['inhale', 'hold', 'exhale'] as const) {
        const words = t(`emergency.breathing.${phase}`);
        const width =
          fontOf(breathingPhase.fontFamily).width(words) * breathingPhase.fontSize * scale;
        expect(width).toBeLessThan(chord(disk, top - 3 * scale));
      }
    }
  },
);

it('leaves petals to see around the disk, even closed on a narrow screen with large text', () => {
  const closed = flowerSize(320) * FLOWER_CLOSED.scale * 0.96;
  expect(closed - diskSize(maxFontScale.breathingPhase)).toBeGreaterThan(40);
});

it('fits the narrowest screen, and stops growing on a wide one', () => {
  expect(flowerSize(320)).toBeLessThan(320);
  expect(flowerSize(800)).toBe(flowerSize(430));
});

// Android draws it once into an image: the path is read once, not on each frame.
it('is one path of a bounded length', () => {
  expect(FLOWER_PATH.match(/M/g)).toHaveLength(48);
  expect(FLOWER_PATH.length).toBeLessThan(30_000);
});
