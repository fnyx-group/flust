import fs from 'node:fs';
import path from 'node:path';

import en from '@/lib/i18n/locales/en.json';

const flow = fs.readFileSync(
  path.join(__dirname, '../e2e/maestro/common/no-filter-problem.yaml'),
  'utf8',
);

// Maestro looks for the whole text, whatever its case.
const pattern = new RegExp(`^(?:${/^- assertNotVisible: (.+)$/m.exec(flow)?.[1]})$`, 'is');

describe('no-filter-problem.yaml', () => {
  it.each([
    ...Object.entries(en.filter.screenTime.problem),
    ['refused', en.filter.refused],
    ['failed', en.filter.failed],
  ])('would see the message "%s"', (_, message) => {
    expect(message).toMatch(pattern);
  });

  it('leaves out what a refusal does show', () => {
    const { problem: _, unconfirmed: __, ...notice } = en.filter.screenTime;
    for (const text of [...Object.values(notice), en.filter.status.off, en.onboarding.filter.later])
      expect(text).not.toMatch(pattern);
  });
});
