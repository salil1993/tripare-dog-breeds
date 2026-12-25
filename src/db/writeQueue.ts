import { Platform } from 'react-native';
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
  if (Platform.OS === 'web') {
    // expo-sqlite web has a single connection and no exclusive transactions; writes are
    // already serialized by queueWrite, so a regular transaction gives the same atomicity.
    type Txn = Parameters<typeof task>[0];
    return queueWrite(() => db.withTransactionAsync(() => task(db as unknown as Txn)));
  }
  return queueWrite(() => db.withExclusiveTransactionAsync(task));
}
