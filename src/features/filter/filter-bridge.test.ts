import { createFilterBridge, type NativeFilter } from './filter-bridge';

const SETTINGS = { youtubeStrict: false };
const WORDS = { channelName: 'Background service', text: 'Running in the background' };

function native(overrides: Partial<NativeFilter> = {}): NativeFilter {
  return {
    getStatus: () => ({
      available: true,
      consent: true,
      running: true,
      enabled: true,
      stopReason: null,
      youtubeStrict: true,
      strictPrivateDns: true,
      otherVpn: false,
      silence: null,
      alwaysOn: true,
      lockdown: false,
      pausedIfUnused: true,
    }),
    takePlace: async () => true,
    requestConsent: async () => true,
    start: async () => true,
    stop: async () => undefined,
    resume: async () => true,
    describe: async () => undefined,
    measure: async () => ({ entries: 304114, bytes: 2737038, loadMillis: 41.5, decideMicros: 6.2 }),
    openUnusedAppSettings: async () => true,
    ...overrides,
  };
}

describe('the filter bridge', () => {
  it('reports the filter as unavailable without the native module, as on iOS', async () => {
    const bridge = createFilterBridge(null);

    expect(bridge.status()).toEqual({ available: false });
    await expect(bridge.requestConsent()).resolves.toBe(false);
    await expect(bridge.start(SETTINGS)).resolves.toBe(false);
    await expect(bridge.resume()).resolves.toBe(false);
    await expect(bridge.measure()).resolves.toBeNull();
    await expect(bridge.stop()).resolves.toBe(false);
    await expect(bridge.openUnusedAppSettings()).resolves.toBe(false);
  });

  it.each(['no-answer', 'offline'] as const)(
    'reads the silence of the resolvers: %s',
    (silence) => {
      const fields = native().getStatus() as object;
      const read = (value: unknown) =>
        createFilterBridge(native({ getStatus: () => ({ ...fields, silence: value }) })).status();
      expect(read(silence)).toMatchObject({ silence });
      expect(read('unexpected')).toMatchObject({ silence: null });
      expect(read(undefined)).toMatchObject({ silence: null });
    },
  );

  it.each([true, false, null])(
    'reads whether Android refuses what is not the VPN: %s',
    (lockdown) => {
      const fields = native().getStatus() as object;
      const getStatus = () => ({ ...fields, lockdown });
      expect(createFilterBridge(native({ getStatus })).status()).toMatchObject({ lockdown });
    },
  );

  it('reads the status, the setting and what it sees of the networks', () => {
    expect(createFilterBridge(native()).status()).toEqual({
      available: true,
      consent: true,
      running: true,
      enabled: true,
      youtubeStrict: true,
      stopReason: null,
      strictPrivateDns: true,
      otherVpn: false,
      silence: null,
      alwaysOn: true,
      lockdown: false,
      pausedIfUnused: true,
    });
  });

  it('reports a build without the VPN service as unavailable', () => {
    const bridge = createFilterBridge(native({ getStatus: () => ({ available: false }) }));

    expect(bridge.status()).toEqual({ available: false });
  });

  it('reads settings it does not know as not known, never as off, and the rest as the defaults', () => {
    const status = createFilterBridge(
      native({
        getStatus: () => ({
          available: true,
          stopReason: 'exploded',
          youtubeStrict: 'yes',
          otherVpn: 1,
          alwaysOn: 'on',
          pausedIfUnused: 0,
        }),
      }),
    ).status();

    expect(status).toEqual({
      available: true,
      consent: false,
      running: false,
      enabled: null,
      youtubeStrict: null,
      stopReason: null,
      strictPrivateDns: false,
      otherVpn: false,
      silence: null,
      alwaysOn: null,
      lockdown: null,
      pausedIfUnused: null,
    });
  });

  it.each(['revoked', 'no-consent', 'failed', 'stopped', 'lists', 'boot-deferred'] as const)(
    'keeps the stop reason %s',
    (reason) => {
      const status = createFilterBridge(
        native({ getStatus: () => ({ available: true, stopReason: reason }) }),
      ).status();

      expect(status).toMatchObject({ stopReason: reason });
    },
  );

  it('keeps that the settings cannot be read', () => {
    const status = createFilterBridge(
      native({ getStatus: () => ({ available: true, enabled: null, youtubeStrict: null }) }),
    ).status();

    expect(status).toMatchObject({ enabled: null, youtubeStrict: null });
  });

  it('reads a status that throws as unavailable', () => {
    const bridge = createFilterBridge(
      native({
        getStatus: () => {
          throw new Error('context lost');
        },
      }),
    );

    expect(bridge.status()).toEqual({ available: false });
  });

  it('reports whether the setting of unused apps opened', async () => {
    await expect(createFilterBridge(native()).openUnusedAppSettings()).resolves.toBe(true);
    await expect(
      createFilterBridge(
        native({ openUnusedAppSettings: async () => false }),
      ).openUnusedAppSettings(),
    ).resolves.toBe(false);
  });

  it('reports a stop the module accepted', async () => {
    await expect(createFilterBridge(native()).stop()).resolves.toBe(true);
  });

  it('passes the settings to the module when the filter starts', async () => {
    const start = jest.fn(async () => true);
    const settings = { youtubeStrict: true };

    await expect(createFilterBridge(native({ start })).start(settings)).resolves.toBe(true);
    expect(start).toHaveBeenCalledWith(settings);
  });

  it('passes the notification words of the current language with each start', async () => {
    const start = jest.fn(async () => true);
    let words = WORDS;
    const bridge = createFilterBridge(native({ start }), () => words);

    await bridge.start(SETTINGS);
    words = { channelName: 'Service en arrière-plan', text: 'Actif en arrière-plan' };
    await bridge.start(SETTINGS);

    expect(start).toHaveBeenNthCalledWith(1, { ...SETTINGS, notification: WORDS });
    expect(start).toHaveBeenNthCalledWith(2, { ...SETTINGS, notification: words });
  });

  it('gives the module the notification words, and nothing without them', async () => {
    const describe = jest.fn(async () => undefined);

    await createFilterBridge(native({ describe }), () => WORDS).describe();
    await createFilterBridge(native({ describe })).describe();

    expect(describe).toHaveBeenCalledTimes(1);
    expect(describe).toHaveBeenCalledWith(WORDS);
  });

  it('ignores a module that cannot take the notification words', async () => {
    const bridge = createFilterBridge(
      native({
        describe: async () => {
          throw new Error('Keystore unavailable');
        },
      }),
      () => WORDS,
    );

    await expect(bridge.describe()).resolves.toBeUndefined();
  });

  it('turns a rejected call into a failed result', async () => {
    const bridge = createFilterBridge(
      native({
        requestConsent: async () => {
          throw new Error('no activity');
        },
        start: async () => 'yes',
        stop: async () => {
          throw new Error('The filter settings cannot be read');
        },
        measure: async () => ({ entries: 1 }),
      }),
    );

    await expect(bridge.stop()).resolves.toBe(false);

    await expect(bridge.requestConsent()).resolves.toBe(false);
    await expect(bridge.start(SETTINGS)).resolves.toBe(false);
    await expect(bridge.measure()).resolves.toBeNull();
  });

  it('reads the measurements, without a start or a resolver when the tunnel has not started yet', async () => {
    await expect(createFilterBridge(native()).measure()).resolves.toEqual({
      entries: 304114,
      bytes: 2737038,
      loadMillis: 41.5,
      decideMicros: 6.2,
      start: null,
      resolver: null,
    });
  });

  it.each(['Quad9', 'DNS.SB', 'Cloudflare', 'DNS.SB (HTTPS)'])(
    'reads %s as the resolver in use',
    async (resolver) => {
      const bridge = createFilterBridge(
        native({
          measure: async () => ({
            entries: 304114,
            bytes: 2737038,
            loadMillis: 41.5,
            decideMicros: 6.2,
            resolver,
          }),
        }),
      );

      await expect(bridge.measure()).resolves.toMatchObject({ resolver });
    },
  );

  it('ignores a resolver it does not know', async () => {
    const bridge = createFilterBridge(
      native({
        measure: async () => ({
          entries: 304114,
          bytes: 2737038,
          loadMillis: 41.5,
          decideMicros: 6.2,
          resolver: 'dns.example',
        }),
      }),
    );

    await expect(bridge.measure()).resolves.toMatchObject({ entries: 304114, resolver: null });
  });

  it('reads the phases of the last tunnel start', async () => {
    const start = {
      listsMillis: 38.2,
      listsCached: false,
      trustMillis: 120.4,
      establishMillis: 9.1,
      totalMillis: 171.3,
    };
    const bridge = createFilterBridge(
      native({
        measure: async () => ({
          entries: 304114,
          bytes: 2737038,
          loadMillis: 41.5,
          decideMicros: 6.2,
          start,
        }),
      }),
    );

    await expect(bridge.measure()).resolves.toMatchObject({ start });
  });

  it('ignores a start it cannot read, and keeps the measure of the lists', async () => {
    const bridge = createFilterBridge(
      native({
        measure: async () => ({
          entries: 304114,
          bytes: 2737038,
          loadMillis: 41.5,
          decideMicros: 6.2,
          start: { listsMillis: 'slow', listsCached: true },
        }),
      }),
    );

    await expect(bridge.measure()).resolves.toMatchObject({ entries: 304114, start: null });
  });
});
