import * as SQLite from 'expo-sqlite';
import { DB_NAME, SCHEMA_SQL } from './schema';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

interface TableColumnInfo {
  name: string;
}

const runMigrations = async (db: SQLite.SQLiteDatabase): Promise<void> => {
  const columns = await db.getAllAsync<TableColumnInfo>('PRAGMA table_info(breeds)');
  const colNames = new Set(columns.map((c) => c.name));
  if (!colNames.has('temperament_tags_json')) {
    await db.execAsync(
      "ALTER TABLE breeds ADD COLUMN temperament_tags_json TEXT NOT NULL DEFAULT '[]';"
    );
  }

  // Also repair databases upgraded by the previous migration, which only added the column.
  await db.execAsync(`
    UPDATE breeds SET temperament_tags_json = json_extract(detail_json, '$.traits.temperament')
    WHERE temperament_tags_json = '[]' AND json_valid(detail_json)
      AND json_type(detail_json, '$.traits.temperament') = 'array'
      AND json_array_length(detail_json, '$.traits.temperament') > 0;
  `);
};

export const getDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(SCHEMA_SQL);
      await runMigrations(db);
      return db;
    })().catch((err: unknown) => {
      // Never retain a rejected promise so user retry can reopen SQLite cleanly
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
};

export const resetDatabaseConnection = (): void => {
  dbPromise = null;
};
