import { Platform } from 'react-native';
import { queueWrite, writeTransaction } from '../db/writeQueue';

describe('SQLite writer coordination', () => {
  it('serializes catalog, thumbnail and sync writes through completion', async () => {
    const events: string[] = [];
    const tasks = ['page', 'thumbnail', 'metadata'].map((name) =>
      queueWrite(async () => {
        events.push(name);
        await Promise.resolve();
        events.push(name + ' done');
      })
    );
    await Promise.all(tasks);
    expect(events).toEqual([
      'page', 'page done', 'thumbnail', 'thumbnail done', 'metadata', 'metadata done',
    ]);
  });

  it('returns the original error and allows the next write to run', async () => {
    const failed = queueWrite(async () => { throw new Error('write failed'); });
    const repair = queueWrite(async () => 283);
    await expect(failed).rejects.toThrow('write failed');
    await expect(repair).resolves.toBe(283);
  });
});

describe('writeTransaction on web', () => {
  it('uses a non-exclusive transaction, since web has no exclusive one', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'web');
    const task = jest.fn(async () => {});
    const db = {
      withExclusiveTransactionAsync: jest.fn(async () => {
        throw new Error('withExclusiveTransactionAsync is not supported on web');
      }),
      withTransactionAsync: jest.fn(async (run: () => Promise<void>) => run()),
    };
    try {
      await writeTransaction(db as never, task);
    } finally {
      os.restore();
    }
    expect(task).toHaveBeenCalledWith(db);
    expect(db.withExclusiveTransactionAsync).not.toHaveBeenCalled();
  });
});
