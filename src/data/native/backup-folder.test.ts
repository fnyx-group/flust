import { pickBackupFolder } from '@/data/native/backup-folder';

type MockFile = {
  name: string;
  written: number[] | null;
  deleted: boolean;
  failWrite: boolean;
};

const mockFiles: MockFile[] = [];
const mockPicker: { outcome: 'picked' | Error } = { outcome: 'picked' };
let mockNameGiven: (name: string) => string = (name) => name;
let mockFailWrite = false;

jest.mock('expo-file-system', () => ({
  Directory: {
    async pickDirectoryAsync() {
      if (mockPicker.outcome instanceof Error) throw mockPicker.outcome;
      return {
        createFile(name: string) {
          const file: MockFile = {
            name: mockNameGiven(name),
            written: null,
            deleted: false,
            failWrite: mockFailWrite,
          };
          mockFiles.push(file);
          return {
            get name() {
              return file.name;
            },
            async write(bytes: Uint8Array) {
              if (file.failWrite) throw new Error('No space left');
              file.written = [...bytes];
            },
            delete() {
              file.deleted = true;
            },
          };
        },
      };
    },
  },
}));

function codedError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

beforeEach(() => {
  mockFiles.length = 0;
  mockPicker.outcome = 'picked';
  mockNameGiven = (name) => name;
  mockFailWrite = false;
});

describe('pickBackupFolder', () => {
  it('writes the file and returns the name the system gave it', async () => {
    mockNameGiven = (name) => name.replace('.flustbackup', ' (1).flustbackup');
    const folder = await pickBackupFolder();

    const name = await folder?.save('flust-2026-12-12.flustbackup', new Uint8Array([1, 2]));

    expect(name).toBe('flust-2026-12-12 (1).flustbackup');
    expect(mockFiles).toEqual([expect.objectContaining({ written: [1, 2], deleted: false })]);
  });

  it('returns no name when the provider keeps it opaque', async () => {
    mockNameGiven = () => 'msf:1000012';
    const folder = await pickBackupFolder();

    expect(await folder?.save('flust-2026-12-12.flustbackup', new Uint8Array([1]))).toBeNull();
  });

  it('deletes a file cut short by a failed write, and fails', async () => {
    mockFailWrite = true;
    const folder = await pickBackupFolder();

    await expect(folder?.save('flust-2026-12-12.flustbackup', new Uint8Array([1]))).rejects.toThrow(
      'No space left',
    );
    expect(mockFiles).toEqual([expect.objectContaining({ deleted: true })]);
  });

  it('reads a closed picker as no folder, by its code', async () => {
    mockPicker.outcome = codedError('ERR_PICKER_CANCELLED', 'Cancelled');

    expect(await pickBackupFolder()).toBeNull();
  });

  it('reads a closed picker as no folder by its message, as a release build renames the code', async () => {
    mockPicker.outcome = codedError(
      'ERR_A',
      'Call to function FileSystem.pickDirectoryAsync has been rejected. Caused by: The file picker was cancelled by the user',
    );

    expect(await pickBackupFolder()).toBeNull();
  });

  it('passes any other failure of the picker on', async () => {
    mockPicker.outcome = codedError('ERR_NO_ACTIVITY', 'No activity');

    await expect(pickBackupFolder()).rejects.toThrow('No activity');
  });
});
