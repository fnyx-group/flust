import { AppState, Platform, Share, type AppStateStatus } from 'react-native';

import { shareReport } from '@/features/errors/share-report';

jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: null }));

afterEach(() => jest.restoreAllMocks());

describe('how long a share lasts', () => {
  let listeners: ((state: AppStateStatus) => void)[] = [];
  const go = (state: AppStateStatus) => listeners.forEach((listener) => listener(state));
  const flush = async () => {
    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
  };

  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: () => void (listeners = listeners.filter((other) => other !== listener)) };
    });
  });

  // React Native answers there before the sheet has even shown.
  it('goes on until flust is back in front on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const ended = jest.fn();
    void shareReport('report').then(ended);
    await flush();
    go('active');
    go('background');
    await flush();
    expect(ended).not.toHaveBeenCalled();
    go('active');
    await flush();
    expect(ended).toHaveBeenCalledWith(true);
    expect(listeners).toHaveLength(0);
  });

  it('ends with the sheet on iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'dismissedAction', activityType: undefined });
    expect(await shareReport('report')).toBe(true);
    expect(listeners).toHaveLength(0);
  });

  it('ends at once when no sheet opens', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('No app'));
    expect(await shareReport('report')).toBe(false);
    expect(listeners).toHaveLength(0);
  });
});
