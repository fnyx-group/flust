import { renderHook } from '@testing-library/react-native';

import { openStorage } from '@/data/open-storage';
import { EMPTY_DRAFT, type OnboardingDraft } from '@/domain/onboarding';
import { err, ok } from '@/domain/result';
import { applyTheme, useThemePreference } from '@/features/appearance/theme-choice';
import { loadSession } from '@/features/session/load-session';
import { i18n } from '@/lib/i18n';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

const START = Date.UTC(2026, 0, 1);
const TODAY = 20_500;
const NO_CHECK_INS = { checkIns: [], lowMoodDismissedDay: null };
const initialLanguage = i18n.language;

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

describe('loadSession', () => {
  afterEach(async () => {
    await i18n.changeLanguage(initialLanguage);
  });

  it('loads the journey and applies the chosen language', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    unwrap(await storage.settings.saveLanguage('fr'));

    expect(await loadSession(storage, TODAY)).toEqual(
      ok({
        journey: journeyOf(START),
        draft: EMPTY_DRAFT,
        unlockedRanks: [],
        announcedSeal: 0,
        latestLapse: null,
        ...NO_CHECK_INS,
      }),
    );
    expect(i18n.language).toBe('fr');
  });

  it('loads the ranks stored as unlocked and the seal announced with the journey', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    unwrap(await storage.ranks.unlock(['novice', 'apprentice']));
    unwrap(await storage.ranks.announceSeal(2));

    expect(await loadSession(storage, TODAY)).toEqual(
      ok({
        journey: journeyOf(START),
        draft: EMPTY_DRAFT,
        unlockedRanks: ['novice', 'apprentice'],
        announcedSeal: 2,
        latestLapse: null,
        ...NO_CHECK_INS,
      }),
    );
  });

  it('loads the last lapse logged, so home can offer to undo it', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    const recorded = unwrap(
      await storage.lapses.record({
        at: START + 1000,
        recordedAt: START + 2000,
        details: null,
        plan: null,
      }),
    );

    expect(await loadSession(storage, TODAY)).toEqual(
      ok({
        journey: journeyOf(START, [START + 1000]),
        draft: EMPTY_DRAFT,
        unlockedRanks: [],
        announcedSeal: 0,
        latestLapse: recorded,
        ...NO_CHECK_INS,
      }),
    );
  });

  it('reports lapses that cannot be read as a storage failure', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    const raw = await rawDatabase();
    await raw.exec('ALTER TABLE lapse RENAME COLUMN recorded_at TO logged_at');
    await raw.close();

    expect(await loadSession(storage, TODAY)).toEqual(err('storage-failed'));
  });

  it('loads the check-ins of the low mood window and the day the card was closed', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    const answers = { mood: 1, urge: 'none', context: [], note: null } as const;
    unwrap(await storage.checkIns.save(TODAY - 14, START, answers));
    const first = unwrap(await storage.checkIns.save(TODAY - 13, START, answers));
    const latest = unwrap(await storage.checkIns.save(TODAY, START, answers));
    unwrap(await storage.settings.saveLowMoodDismissedDay(TODAY - 1));

    expect(await loadSession(storage, TODAY)).toEqual(
      ok({
        journey: journeyOf(START),
        draft: EMPTY_DRAFT,
        unlockedRanks: [],
        announcedSeal: 0,
        latestLapse: null,
        checkIns: [latest, first],
        lowMoodDismissedDay: TODAY - 1,
      }),
    );
  });

  it('reports check-ins that cannot be read as a storage failure', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    const raw = await rawDatabase();
    await raw.exec('DROP TABLE check_in');
    await raw.close();

    expect(await loadSession(storage, TODAY)).toEqual(err('storage-failed'));
  });

  it('shows the low mood card again when its dismissal cannot be read', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    jest
      .spyOn(storage.settings, 'loadLowMoodDismissedDay')
      .mockResolvedValue(err('storage-failed'));

    expect(unwrap(await loadSession(storage, TODAY)).lowMoodDismissedDay).toBeNull();
  });

  it('reports unlocked ranks that cannot be read as a storage failure', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START));
    const raw = await rawDatabase();
    await raw.exec('DROP TABLE unlocked_rank');
    await raw.close();

    expect(await loadSession(storage, TODAY)).toEqual(err('storage-failed'));
  });

  it('goes back to the device language when none is stored, as after an erase', async () => {
    const { storage } = await setUp();
    await i18n.changeLanguage(initialLanguage === 'fr' ? 'en' : 'fr');

    unwrap(await loadSession(storage, TODAY));
    expect(i18n.language).toBe(initialLanguage);
  });

  it('follows the device language when it is the one chosen', async () => {
    const { storage } = await setUp();
    unwrap(await storage.settings.saveLanguage('device'));
    await i18n.changeLanguage(initialLanguage === 'fr' ? 'en' : 'fr');

    unwrap(await loadSession(storage, TODAY));
    expect(i18n.language).toBe(initialLanguage);
  });

  it('keeps the device language when the stored one is unknown', async () => {
    const { storage } = await setUp();
    unwrap(await storage.settings.saveLanguage('it'));

    unwrap(await loadSession(storage, TODAY));
    expect(i18n.language).toBe(initialLanguage);
  });

  it('starts an empty onboarding when nothing was answered yet', async () => {
    const { storage } = await setUp();
    expect(await loadSession(storage, TODAY)).toEqual(
      ok({
        journey: null,
        draft: EMPTY_DRAFT,
        unlockedRanks: [],
        announcedSeal: 0,
        latestLapse: null,
        ...NO_CHECK_INS,
      }),
    );
  });

  it('resumes the onboarding on the step and with the answers it was left at', async () => {
    const { storage } = await setUp();
    const draft: OnboardingDraft = {
      step: 'plan',
      answers: { ...EMPTY_DRAFT.answers, riskMoments: ['stress'] },
    };
    unwrap(await storage.onboarding.saveDraft(draft));

    expect(await loadSession(storage, TODAY)).toEqual(
      ok({
        journey: null,
        draft,
        unlockedRanks: [],
        announcedSeal: 0,
        latestLapse: null,
        ...NO_CHECK_INS,
      }),
    );
  });

  // A corrupted journey used to be reported like a storage failure, which only offered a retry
  // that reads the same data again.
  it('reports a corrupted journey as such, so that a reset is offered', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run('INSERT INTO journey (id, start_at) VALUES (1, -5)');
    await raw.close();

    expect(await loadSession(storage, TODAY)).toEqual(err('journey-corrupted'));
  });

  // A lapse the journey leaves out has no undo, which would fail, and no support line.
  it('opens with everything when a lapse comes before the start', async () => {
    const { storage, rawDatabase } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START, [START + 10]));
    const raw = await rawDatabase();
    await raw.run('INSERT INTO lapse (at, recorded_at) VALUES (?, ?)', [START - 1, START + 20]);
    await raw.close();

    const { journey, latestLapse } = unwrap(await loadSession(storage, TODAY));
    expect(journey).toEqual(journeyOf(START, [START + 10]));
    expect(latestLapse).toEqual({ id: 1, at: START + 10, recordedAt: null });
  });

  it('reports a draft that cannot be read as a storage failure, instead of starting over', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.exec('DROP TABLE onboarding_draft');
    await raw.close();

    expect(await loadSession(storage, TODAY)).toEqual(err('storage-failed'));
  });

  it('reports a storage failure as temporary', async () => {
    const { storage } = await setUp();
    await storage.close();

    expect(await loadSession(storage, TODAY)).toEqual(err('storage-failed'));
  });

  it('is dark for this run when the theme cannot be read, and leaves the stored one', async () => {
    const { storage } = await setUp();
    unwrap(await storage.settings.saveTheme('light'));
    applyTheme('light');
    const failing = {
      ...storage,
      settings: { ...storage.settings, loadTheme: async () => err('storage-failed' as const) },
    };

    expect((await loadSession(failing, TODAY)).ok).toBe(true);
    const { result } = await renderHook(useThemePreference);
    expect(result.current).toBe('dark');
    expect(await storage.settings.loadTheme()).toEqual(ok('light'));
  });

  it('reports an unexpected error as a storage failure, so the retry screen shows', async () => {
    const { storage } = await setUp();
    const failing = {
      ...storage,
      journey: {
        load: () => Promise.reject(new Error('unexpected')),
      },
    };

    expect(await loadSession(failing, TODAY)).toEqual(err('storage-failed'));
  });
});
