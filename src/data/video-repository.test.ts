import { openStorage } from '@/data/open-storage';
import { DATABASE_NAME } from '@/data/storage-deps';
import type { VideoOrigin } from '@/data/video-repository';
import { err, ok } from '@/domain/result';
import { MS_PER_DAY } from '@/domain/time';
import { CURRENT_VIDEO_VERSION } from '@/domain/video';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

const DAY = 20_000;
const AT = DAY * MS_PER_DAY;
const origin: VideoOrigin = { day: DAY, at: AT, offset: 60 };
const whole = { durationMs: 5000, sizeBytes: 100 };

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  async function record() {
    const video = unwrap(await storage.videos.create(origin));
    fake.disk.videos.add(video.id);
    return video;
  }
  async function change(sql: string) {
    const raw = await fake.rawDatabase();
    await raw.exec(sql);
    await raw.close();
  }
  const fileHolds = (text: string) =>
    Buffer.from(fake.disk.stored.get(DATABASE_NAME)?.bytes ?? []).includes(text);
  return { ...fake, storage, record, change, fileHolds };
}

describe('video repository', () => {
  it('saves the row, its key and the current version before the recording', async () => {
    const { storage, disk } = await setUp();
    const video = unwrap(await storage.videos.create(origin));

    expect(video).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{32}$/),
      key: expect.stringMatching(/^[0-9a-f]{64}$/),
      day: DAY,
      createdAt: AT,
      offset: 60,
      version: CURRENT_VIDEO_VERSION,
      state: 'recording',
      durationMs: null,
      sizeBytes: null,
      chunks: null,
    });
    expect(
      disk.query(DATABASE_NAME, 'SELECT id, encryption_key, format_version FROM video'),
    ).toEqual([{ id: video.id, encryption_key: video.key, format_version: CURRENT_VIDEO_VERSION }]);
  });

  it('gives each video its own id and key', async () => {
    const { record } = await setUp();
    const [a, b] = [await record(), await record()];
    expect(a.id).not.toBe(b.id);
    expect(a.key).not.toBe(b.key);
  });

  it('saves nothing when the random source fails or gives too little', async () => {
    const fake = createFakeStorage();
    let broken = false;
    const storage = unwrap(
      await openStorage({
        ...fake.deps,
        randomBytes: async (count) => {
          if (!broken) return fake.randomBytes(count);
          return new Uint8Array(count - 1);
        },
      }),
    );
    broken = true;
    expect(await storage.videos.create(origin)).toEqual(err('storage-failed'));
    expect(await storage.videos.list()).toEqual(ok([]));
  });

  it('rolls back a row that could not be read again', async () => {
    const { storage } = await setUp();
    expect(await storage.videos.create({ ...origin, at: -1 })).toEqual(err('storage-failed'));
    expect(await storage.videos.list()).toEqual(ok([]));
  });

  it('lists the latest video first, without any key', async () => {
    const { storage } = await setUp();
    const old = unwrap(await storage.videos.create({ ...origin, day: DAY - 1 }));
    const early = unwrap(await storage.videos.create(origin));
    const late = unwrap(await storage.videos.create({ ...origin, at: AT + 1 }));

    const videos = unwrap(await storage.videos.list());
    expect(videos.map(({ id }) => id)).toEqual([late.id, early.id, old.id]);
    for (const video of videos) expect(video).not.toHaveProperty('key');
  });

  it('marks a recording complete, with its duration and size', async () => {
    const { storage, record } = await setUp();
    const video = await record();

    expect(await storage.videos.markComplete(video.id, whole)).toEqual(ok(undefined));
    expect(await storage.videos.get(video.id)).toEqual(
      ok({ ...video, ...whole, state: 'complete' }),
    );
  });

  it('marks a recording interrupted, with its good chunks', async () => {
    const { storage, record } = await setUp();
    const video = await record();

    unwrap(
      await storage.videos.markInterrupted(video.id, {
        durationMs: null,
        sizeBytes: 200,
        chunks: 3,
      }),
    );
    expect(await storage.videos.get(video.id)).toEqual(
      ok({ ...video, state: 'interrupted', sizeBytes: 200, chunks: 3 }),
    );
  });

  it('refuses an interrupted video without a good chunk', async () => {
    const { storage, record } = await setUp();
    const video = await record();

    expect(await storage.videos.markInterrupted(video.id, { ...whole, chunks: 0 })).toEqual(
      err('storage-failed'),
    );
    expect(await storage.videos.get(video.id)).toEqual(ok(video));
  });

  it('marks a video damaged, and keeps its duration and size', async () => {
    const { storage, record } = await setUp();
    const video = await record();
    unwrap(await storage.videos.markInterrupted(video.id, { ...whole, chunks: 3 }));

    expect(await storage.videos.markDamaged(video.id)).toEqual(ok(undefined));
    expect(await storage.videos.markDamaged(video.id)).toEqual(ok(undefined));
    expect(await storage.videos.get(video.id)).toEqual(
      ok({ ...video, ...whole, state: 'damaged' }),
    );
  });

  it('only ends a video that is being recorded', async () => {
    const { storage, record } = await setUp();
    const video = await record();
    unwrap(await storage.videos.markComplete(video.id, whole));

    expect(await storage.videos.markComplete(video.id, { ...whole, sizeBytes: 1 })).toEqual(
      err('not-found'),
    );
    expect(await storage.videos.markInterrupted(video.id, { ...whole, chunks: 1 })).toEqual(
      err('not-found'),
    );
    expect(await storage.videos.get(video.id)).toEqual(
      ok({ ...video, ...whole, state: 'complete' }),
    );
  });

  it('reports a video that does not exist', async () => {
    const { storage, record } = await setUp();
    const { id } = await record();
    unwrap(await storage.videos.remove(id));

    expect(await storage.videos.get(id)).toEqual(ok(null));
    expect(await storage.videos.markComplete(id, whole)).toEqual(err('not-found'));
    expect(await storage.videos.markDamaged(id)).toEqual(err('not-found'));
  });

  it('never calls a missing video damaged', async () => {
    const { storage, record, change } = await setUp();
    const { id } = await record();
    await change("UPDATE video SET state = 'missing'");

    expect(await storage.videos.markDamaged(id)).toEqual(err('not-found'));
  });

  // A newer flust wrote it: it is listed as it is, and only opening it is refused.
  it('refuses to open an unknown version, without its key and without calling it damaged', async () => {
    const { storage, record, change } = await setUp();
    const video = await record();
    unwrap(await storage.videos.markComplete(video.id, whole));
    await change(`UPDATE video SET format_version = ${CURRENT_VIDEO_VERSION + 1}`);

    expect(await storage.videos.get(video.id)).toEqual(err('unknown-version'));
    expect(unwrap(await storage.videos.list())).toMatchObject([
      { id: video.id, version: CURRENT_VIDEO_VERSION + 1, state: 'complete' },
    ]);
  });

  it('changes nothing about a video of an unknown version', async () => {
    const { storage, record, change } = await setUp();
    const { id } = await record();
    await change(`UPDATE video SET format_version = ${CURRENT_VIDEO_VERSION + 1}`);
    const before = await storage.videos.list();

    expect(await storage.videos.markDamaged(id)).toEqual(err('unknown-version'));
    expect(await storage.videos.markComplete(id, whole)).toEqual(err('unknown-version'));
    expect(await storage.videos.markInterrupted(id, { ...whole, chunks: 1 })).toEqual(
      err('unknown-version'),
    );
    expect(await storage.videos.list()).toEqual(before);
  });

  it('reads no row that fails validation', async () => {
    const { storage, record, change } = await setUp();
    const { id } = await record();
    await change('UPDATE video SET created_at = -1');

    expect(await storage.videos.list()).toEqual(ok([]));
    expect(await storage.videos.get(id)).toEqual(ok(null));
  });

  it('reports a database that fails', async () => {
    const { storage, record } = await setUp();
    const { id } = await record();
    await storage.close();

    expect(await storage.videos.create(origin)).toEqual(err('storage-failed'));
    expect(await storage.videos.list()).toEqual(err('storage-failed'));
    expect(await storage.videos.get(id)).toEqual(err('storage-failed'));
    expect(await storage.videos.markComplete(id, whole)).toEqual(err('storage-failed'));
  });
});

describe('removing a video', () => {
  it('overwrites its key and deletes its file, and no other', async () => {
    const { storage, record, disk, fileHolds } = await setUp();
    const gone = await record();
    const kept = await record();
    expect(fileHolds(gone.key)).toBe(true);

    expect(await storage.videos.remove(gone.id)).toEqual(ok(undefined));
    expect(fileHolds(gone.key)).toBe(false);
    expect(fileHolds(kept.key)).toBe(true);
    expect([...disk.videos]).toEqual([kept.id]);
    expect(unwrap(await storage.videos.list()).map(({ id }) => id)).toEqual([kept.id]);
  });

  it('succeeds when the video is already gone', async () => {
    const { storage, record } = await setUp();
    const { id } = await record();
    unwrap(await storage.videos.remove(id));
    expect(await storage.videos.remove(id)).toEqual(ok(undefined));
  });

  it('deletes the row before the file', async () => {
    const { deps, record, disk } = await setUp();
    const video = await record();
    const rows: number[] = [];
    const storage = unwrap(
      await openStorage({
        ...deps,
        videoFiles: {
          list: disk.videoFiles.list,
          remove: async (name) => {
            rows.push(disk.query(DATABASE_NAME, 'SELECT id FROM video').length);
            await disk.videoFiles.remove(name);
          },
        },
      }),
    );

    unwrap(await storage.videos.remove(video.id));
    expect(rows).toEqual([0]);
  });

  it('keeps the file when the row cannot be deleted', async () => {
    const { storage, record, disk } = await setUp();
    const video = await record();
    await storage.close();

    expect(await storage.videos.remove(video.id)).toEqual(err('storage-failed'));
    expect([...disk.videos]).toEqual([video.id]);
  });

  it('lets the next launch delete a file that stayed', async () => {
    const { storage, record, disk, deps } = await setUp();
    const video = await record();
    disk.failNext('remove-video');

    expect(await storage.videos.remove(video.id)).toEqual(ok(undefined));
    expect([...disk.videos]).toEqual([video.id]);
    await storage.close();

    unwrap(await openStorage(deps));
    expect(disk.videos.size).toBe(0);
  });

  it('works where there is no video folder', async () => {
    const fake = createFakeStorage();
    const storage = unwrap(await openStorage({ ...fake.deps, videoFiles: null }));
    const { id } = unwrap(await storage.videos.create(origin));
    expect(await storage.videos.remove(id)).toEqual(ok(undefined));
  });
});
