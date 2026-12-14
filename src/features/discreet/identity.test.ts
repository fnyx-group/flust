import { applyIdentity, readIdentity } from '@/features/discreet/identity';

describe('readIdentity', () => {
  it.each(['default', 'discreet'] as const)('reads %s', async (identity) => {
    await expect(readIdentity({ identity: () => Promise.resolve(identity) })).resolves.toBe(
      identity,
    );
  });

  it('reads nothing from an unknown answer, a failure or a missing module', async () => {
    await expect(readIdentity({ identity: () => Promise.resolve('Discreet') })).resolves.toBeNull();
    await expect(
      readIdentity({ identity: () => Promise.reject(new Error('no context')) }),
    ).resolves.toBeNull();
    await expect(readIdentity({})).resolves.toBeNull();
    await expect(readIdentity(null)).resolves.toBeNull();
  });
});

describe('applyIdentity', () => {
  it('asks the phone for the identity', async () => {
    const setIdentity = jest.fn(() => Promise.resolve(undefined));

    await expect(applyIdentity('discreet', { setIdentity })).resolves.toBe(true);
    expect(setIdentity).toHaveBeenCalledWith('discreet');
  });

  it('reports a failure or a missing module', async () => {
    await expect(
      applyIdentity('default', { setIdentity: () => Promise.reject(new Error('refused')) }),
    ).resolves.toBe(false);
    await expect(applyIdentity('default', {})).resolves.toBe(false);
    await expect(applyIdentity('default', null)).resolves.toBe(false);
  });
});
