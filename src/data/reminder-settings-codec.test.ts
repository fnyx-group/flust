import * as fc from 'fast-check';

import { decodeReminderSettings, encodeReminderSettings } from '@/data/reminder-settings-codec';
import {
  DEFAULT_REMINDER_SETTINGS,
  MINUTES_PER_DAY,
  type ReminderSettings,
} from '@/domain/reminders';

const settingsArb: fc.Arbitrary<ReminderSettings> = fc.record({
  checkIn: fc.record({ on: fc.boolean(), minute: fc.nat({ max: MINUTES_PER_DAY - 1 }) }),
  riskHours: fc.boolean(),
  ranks: fc.boolean(),
  harderHours: fc.option(
    fc.record({
      on: fc.boolean(),
      weekday: fc.constantFrom(null, 1, 3, 7),
      minute: fc.nat({ max: MINUTES_PER_DAY - 1 }),
    }),
    { nil: null },
  ),
  checkInSince: fc.option(fc.integer({ min: 0, max: 100_000 }), { nil: null }),
});

describe('reminder settings codec', () => {
  it('reads back what it wrote', async () => {
    await fc.assert(
      fc.property(settingsArb, (settings) => {
        expect(decodeReminderSettings(encodeReminderSettings(settings))).toEqual(settings);
      }),
    );
  });

  it('starts with everything off when nothing is stored', () => {
    expect(decodeReminderSettings(null)).toEqual(DEFAULT_REMINDER_SETTINGS);
  });

  it.each(['', 'not json', '[]', '42', 'null'])('reads %p as the defaults', (text) => {
    expect(decodeReminderSettings(text)).toEqual(DEFAULT_REMINDER_SETTINGS);
  });

  it('falls back field by field, and turns a damaged reminder off', () => {
    const text = JSON.stringify({
      checkIn: { on: true, minute: 2000 },
      riskHours: 1,
      ranks: true,
      checkInSince: 1.5,
    });
    expect(decodeReminderSettings(text)).toEqual({
      checkIn: { on: true, minute: DEFAULT_REMINDER_SETTINGS.checkIn.minute },
      riskHours: false,
      ranks: true,
      harderHours: null,
      checkInSince: null,
    });
  });

  it.each([
    [
      { on: true, weekday: null, minute: 1410 },
      { on: true, weekday: null, minute: 1410 },
    ],
    [
      { on: 'yes', weekday: 1, minute: 0 },
      { on: false, weekday: 1, minute: 0 },
    ],
    [{ on: true, weekday: 8, minute: 0 }, null],
    [{ on: true, minute: 0 }, null],
    [{ on: true, weekday: 1, minute: 1440 }, null],
    ['on', null],
  ])('reads the suggested reminder %j as %j', (stored, read) => {
    const text = JSON.stringify({ harderHours: stored });
    expect(decodeReminderSettings(text).harderHours).toEqual(read);
  });

  // As flust wrote them until December 2026, with a quote of the day that is no more.
  it('reads older settings, and leaves out only the reminder that is gone', () => {
    const { checkIn, riskHours, ranks, checkInSince } = {
      checkIn: { on: true, minute: 20 * 60 },
      riskHours: true,
      ranks: false,
      checkInSince: 20_800,
    };
    const older = JSON.stringify({
      checkIn,
      thought: { on: true, minute: 450 },
      riskHours,
      ranks,
      checkInSince,
    });
    const read = decodeReminderSettings(older);
    expect(read).toEqual({ checkIn, riskHours, ranks, checkInSince, harderHours: null });
    expect(encodeReminderSettings(read)).not.toContain('thought');
  });

  it('never throws, whatever is stored', async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        expect(() => decodeReminderSettings(text)).not.toThrow();
      }),
    );
  });
});
