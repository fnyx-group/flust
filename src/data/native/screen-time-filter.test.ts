import fs from 'node:fs';
import path from 'node:path';

import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

import { eraseFilter } from '@/data/native/screen-time-filter';

jest.mock('expo', () => ({ requireNativeModule: jest.fn() }));

const lookUp = jest.mocked(requireNativeModule);
const swift = fs.readFileSync(
  path.join(__dirname, '../../../modules/flust-filter/ios/FlustFilterModule.swift'),
  'utf8',
);

function setUp(turnOff: () => Promise<void> = async () => undefined) {
  const native = {
    getState: jest.fn(),
    requestAuthorization: jest.fn(),
    turnOn: jest.fn(),
    turnOff: jest.fn(turnOff),
  };
  lookUp.mockReturnValue(native);
  return native;
}

afterEach(() => {
  jest.restoreAllMocks();
  lookUp.mockReset();
});

describe('eraseFilter', () => {
  it("clears Apple's store on iOS, and asks for nothing", async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const native = setUp();

    await eraseFilter();

    expect(lookUp).toHaveBeenCalledWith('FlustFilter');
    expect(native.turnOff).toHaveBeenCalledTimes(1);
    expect(native.requestAuthorization).not.toHaveBeenCalled();
    expect(native.turnOn).not.toHaveBeenCalled();
  });

  it('fails when the store still holds the filter', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    setUp(async () => {
      throw Object.assign(new Error('The Screen Time filter failed'), { code: 'not-cleared' });
    });

    await expect(eraseFilter()).rejects.toMatchObject({ code: 'not-cleared' });
  });

  it('fails in an iOS build without the module, rather than leave the filter unseen', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    lookUp.mockImplementation(() => {
      throw new Error('Cannot find native module');
    });

    await expect(eraseFilter()).rejects.toThrow('Cannot find native module');
  });

  it('leaves the Android filter on', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    setUp();

    await eraseFilter();

    expect(lookUp).not.toHaveBeenCalled();
  });

  // No iPhone runs this yet: a name that differs would only show there.
  it('calls the module and the functions that the Swift declares', () => {
    expect(swift).toContain('Name("FlustFilter")');
    expect([...swift.matchAll(/Function\("(\w+)"\)/g)].map((match) => match[1])).toEqual(
      Object.keys(setUp()),
    );
  });
});
