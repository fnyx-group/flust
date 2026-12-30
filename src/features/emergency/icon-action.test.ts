import { createIconAction } from '@/features/emergency/icon-action';

describe('the action of the icon', () => {
  it('hands the label to the phone, and takes it back', async () => {
    const native = {
      setIconAction: jest.fn(async () => undefined),
      clearIconAction: jest.fn(async () => undefined),
    };
    const action = createIconAction(native);

    await action.show('Breathe');
    await action.hide();

    expect(native.setIconAction).toHaveBeenCalledWith('Breathe');
    expect(native.clearIconAction).toHaveBeenCalledTimes(1);
  });

  it('counts only a tap that the phone tells of', async () => {
    const tapOf = (answer: unknown) =>
      createIconAction({ takeIconTap: async () => answer }).takeTap();

    expect(await tapOf(5_000)).toBe(5_000);
    expect(await tapOf(null)).toBeNull();
    expect(await tapOf(true)).toBeNull();
    expect(await tapOf('/emergency')).toBeNull();
    expect(await createIconAction(null).takeTap()).toBeNull();
  });

  it('is quiet when the phone refuses it', async () => {
    const refuse = async () => Promise.reject(new Error('refused'));
    const action = createIconAction({
      setIconAction: refuse,
      clearIconAction: refuse,
      takeIconTap: refuse,
    });

    await expect(action.show('Breathe')).resolves.toBeUndefined();
    await expect(action.hide()).resolves.toBeUndefined();
    await expect(action.takeTap()).resolves.toBeNull();
  });

  it('stops listening', () => {
    const remove = jest.fn();
    const listener = jest.fn();
    const addListener = jest.fn(() => ({ remove }));

    createIconAction({ addListener }).onTap(listener)();

    expect(addListener).toHaveBeenCalledWith('onIconTap', listener);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(() => createIconAction(null).onTap(listener)()).not.toThrow();
  });
});
