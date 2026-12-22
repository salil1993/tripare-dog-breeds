import { queueWrite } from '../db/writeQueue';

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
