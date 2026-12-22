import type { SQLiteDatabase } from 'expo-sqlite';

// Exclusive transactions use their own connections. WAL permits concurrent reads,
// but catalog, detail, metadata and image writes still share one SQLite writer.
let tail: Promise<void> = Promise.resolve();

export function queueWrite<T>(write: () => Promise<T>): Promise<T> {
  const result = tail.then(write);
  tail = result.then(() => undefined, () => undefined);
  return result;
}

export function writeTransaction(
  db: SQLiteDatabase,
  task: Parameters<SQLiteDatabase['withExclusiveTransactionAsync']>[0]
): Promise<void> {
  return queueWrite(() => db.withExclusiveTransactionAsync(task));
}
