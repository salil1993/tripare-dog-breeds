import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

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
  task: (txn: SQLiteDatabase) => Promise<void>
): Promise<void> {
  return queueWrite(() => {
    // Web has no exclusive transactions. The queue still keeps our writes out of each other's way.
    if (Platform.OS === 'web') return db.withTransactionAsync(() => task(db));
    return db.withExclusiveTransactionAsync(task);
  });
}
