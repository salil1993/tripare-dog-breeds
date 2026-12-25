import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { ImageVariant } from '../api/types';
import { ENV } from '../config/env';
import { queueWrite, writeTransaction } from '../db/writeQueue';
import { getDatabase } from '../db/database';

export interface CachedImageRecord {
  url: string;
  localPath: string;
  variant: ImageVariant;
  bytes: number;
  lastAccessedAt: number;
  createdAt: number;
}

interface CachedImageRow {
  url: string;
  local_path: string;
  variant: string;
  bytes: number;
  last_accessed_at: number;
  created_at: number;
}

export interface CacheStats {
  totalBytes: number;
  maxBytes: number;
  entryCount: number;
}

const VARIANT_EVICTION_PRIORITY: Record<ImageVariant, number> = {
  // Evict large/url first, then medium, preserving thumbnails longest for offline list scrolling
  url: 0,
  large: 1,
  medium: 2,
  thumb: 3,
};

const toImageVariant = (raw: string): ImageVariant => {
  if (raw === 'thumb' || raw === 'medium' || raw === 'large' || raw === 'url') {
    return raw;
  }
  return 'url';
};

export const hashUrlToFilename = (url: string): string => {
  let hash1 = 2166136261;
  let hash2 = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    const code = url.charCodeAt(i);
    hash1 ^= code;
    hash1 = Math.imul(hash1, 16777619);
    hash2 ^= code + i;
    hash2 = Math.imul(hash2, 16777619);
  }
  return `dog_${(hash1 >>> 0).toString(16)}_${(hash2 >>> 0).toString(16)}.img`;
};

/**
 * Pure LRU + variant-priority eviction planner (unit-testable without native FS).
 * Evicts lower-priority variants (large/url -> medium -> thumb) in LRU order until
 * `totalBytes + incomingBytes <= maxBytes`.
 */
export const computeEvictionCandidates = (
  entries: readonly CachedImageRecord[],
  incomingBytes: number,
  maxBytes: number
): CachedImageRecord[] => {
  if (incomingBytes > maxBytes || maxBytes <= 0) {
    return [];
  }
  const currentTotal = entries.reduce((sum, item) => sum + item.bytes, 0);
  const targetBytes = Math.max(0, maxBytes - Math.max(0, incomingBytes));
  if (currentTotal <= targetBytes) return [];

  const sorted = [...entries].sort((a, b) => {
    const prioDiff =
      VARIANT_EVICTION_PRIORITY[a.variant] - VARIANT_EVICTION_PRIORITY[b.variant];
    if (prioDiff !== 0) return prioDiff;
    return a.lastAccessedAt - b.lastAccessedAt;
  });

  const toEvict: CachedImageRecord[] = [];
  let remaining = currentTotal;

  for (const entry of sorted) {
    if (remaining <= targetBytes) break;
    toEvict.push(entry);
    remaining -= entry.bytes;
  }

  return toEvict;
};

// expo-file-system has no web implementation; web streams remotely and relies on the browser cache.
const DISK_CACHE_SUPPORTED = Platform.OS !== 'web';

const CACHE_DIR_NAME = 'dog-image-cache';
const inFlightDownloads = new Map<string, Promise<string | null>>();

// Only background batches wait. Visible rows can still request a missing thumbnail.
const SCROLL_IDLE_MS = 250;
let resumePrefetchAt = 0;

export const noteListScroll = (): void => {
  resumePrefetchAt = Date.now() + SCROLL_IDLE_MS;
};

const waitForListIdle = async (signal?: AbortSignal): Promise<void> => {
  while (!signal?.aborted) {
    const delay = resumePrefetchAt - Date.now();
    if (delay <= 0) return;
    await new Promise<void>((resolve) => setTimeout(resolve, delay));
  }
};

// Serialize cache eviction + SQLite insertion so concurrent downloads never race on free space
let admissionQueue: Promise<unknown> = Promise.resolve();

const enqueueAdmission = <T>(task: () => Promise<T>): Promise<T> => {
  const next = admissionQueue.then(task, task);
  admissionQueue = next.catch(() => undefined);
  return next;
};

const ensureCacheDir = (): Directory => {
  const dir = new Directory(Paths.cache, CACHE_DIR_NAME);
  if (!dir.exists) {
    dir.create({ idempotent: true });
  }
  return dir;
};

const safeDeleteFile = (uriOrFile: string | File): void => {
  try {
    const file = typeof uriOrFile === 'string' ? new File(uriOrFile) : uriOrFile;
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore file cleanup failures
  }
};

const admitFileUnderLock = async (
  url: string,
  localUri: string,
  variant: ImageVariant,
  bytes: number,
  maxBytes: number
): Promise<boolean> => {
  return enqueueAdmission(async () => {
    // Never evict valid entries for an image larger than the entire cache cap
    if (bytes <= 0 || bytes > maxBytes) {
      safeDeleteFile(localUri);
      return false;
    }

    const db = await getDatabase();
    // Stay inside the admission queue from the budget check through commit.
    const usage = await db.getFirstAsync<{ totalBytes: number | null }>(
      'SELECT SUM(bytes) as totalBytes FROM cached_images WHERE url <> ?', [url]
    );
    let victims: CachedImageRecord[] = [];
    if ((usage?.totalBytes ?? 0) + bytes > maxBytes) {
      const rows = await db.getAllAsync<CachedImageRow>(
        `SELECT url, local_path, variant, bytes, last_accessed_at, created_at
         FROM cached_images WHERE url <> ?`, [url]
      );
      victims = computeEvictionCandidates(rows.map((row) => ({
        url: row.url,
        localPath: row.local_path,
        variant: toImageVariant(row.variant),
        bytes: row.bytes,
        lastAccessedAt: row.last_accessed_at,
        createdAt: row.created_at,
      })), bytes, maxBytes);
    }
    const now = Date.now();

    await writeTransaction(db, async (txn) => {
      if (victims.length > 0) {
        const delStmt = await txn.prepareAsync('DELETE FROM cached_images WHERE url = ?');
        try {
          for (const victim of victims) {
            await delStmt.executeAsync([victim.url]);
          }
        } finally {
          await delStmt.finalizeAsync();
        }
      }

      await txn.runAsync(
        `INSERT INTO cached_images (url, local_path, variant, bytes, last_accessed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(url) DO UPDATE SET
           local_path = excluded.local_path,
           variant = excluded.variant,
           bytes = excluded.bytes,
           last_accessed_at = excluded.last_accessed_at`,
        [url, localUri, variant, bytes, now, now]
      );
    });

    // Delete evicted files after DB commit succeeds
    for (const victim of victims) {
      safeDeleteFile(victim.localPath);
    }

    return true;
  });
};

export const imageCacheService = {
  async removeMissingThumbnails(): Promise<void> {
    if (!DISK_CACHE_SUPPORTED) return;
    await enqueueAdmission(async () => {
      const db = await getDatabase();
      const rows = await db.getAllAsync<{ url: string; local_path: string }>(
        'SELECT url, local_path, variant, bytes FROM cached_images WHERE variant = ?',
        ['thumb']
      );
      for (let index = 0; index < rows.length; index += 16) {
        for (const row of rows.slice(index, index + 16)) {
          if (!new File(row.local_path).exists) {
            await queueWrite(() => db.runAsync('DELETE FROM cached_images WHERE url = ?', [row.url]));
          }
        }
        // Yield between filesystem batches to keep scrolling responsive.
        if (index + 16 < rows.length) await new Promise((resolve) => setTimeout(resolve, 0));
      }
    });
  },

  async getCachedUri(url: string): Promise<string | null> {
    if (!url || !DISK_CACHE_SUPPORTED) return null;
    try {
      const db = await getDatabase();
      const row = await db.getFirstAsync<CachedImageRow>(
        `SELECT url, local_path, variant, bytes, last_accessed_at, created_at
         FROM cached_images WHERE url = ?`,
        [url]
      );
      if (!row) return null;

      const file = new File(row.local_path);
      if (!file.exists) {
        await queueWrite(() => db.runAsync('DELETE FROM cached_images WHERE url = ?', [url]));
        return null;
      }

      await queueWrite(() => db.runAsync('UPDATE cached_images SET last_accessed_at = ? WHERE url = ?', [
        Date.now(),
        url,
      ]));
      return row.local_path;
    } catch {
      return null;
    }
  },

  async ensureCached(
    url: string,
    variant: ImageVariant,
    maxBytes: number = ENV.imageCacheMaxBytes
  ): Promise<string | null> {
    if (!url || maxBytes <= 0 || !DISK_CACHE_SUPPORTED) return null;

    const existing = await this.getCachedUri(url);
    if (existing) return existing;

    const active = inFlightDownloads.get(url);
    if (active) return active;

    const downloadPromise = (async (): Promise<string | null> => {
      const dir = ensureCacheDir();
      const destFile = new File(dir, hashUrlToFilename(url));

      try {
        const downloaded = await File.downloadFileAsync(url, destFile, { idempotent: true });
        if (!downloaded.exists) return null;

        const info = downloaded.info();
        const bytes = typeof info.size === 'number' && info.size > 0 ? info.size : 0;
        if (bytes <= 0 || bytes > maxBytes) {
          safeDeleteFile(downloaded);
          return null;
        }

        const admitted = await admitFileUnderLock(url, downloaded.uri, variant, bytes, maxBytes);
        return admitted ? downloaded.uri : null;
      } catch {
        safeDeleteFile(destFile);
        return null;
      } finally {
        inFlightDownloads.delete(url);
      }
    })();

    inFlightDownloads.set(url, downloadPromise);
    return downloadPromise;
  },

  /**
   * Warms thumbnails sequentially in small batches within budget, stopping cleanly
   * on cancellation or if thumbnails approach the configured cache cap.
   */
  async prefetchThumbnails(
    urls: readonly string[],
    options: {
      concurrency?: number;
      signal?: AbortSignal;
      maxBytes?: number;
      onProgress?: (cached: number, total: number) => void;
    } = {}
  ): Promise<{ cachedCount: number }> {
    const concurrency = options.concurrency ?? 2;
    const maxBytes = options.maxBytes ?? ENV.imageCacheMaxBytes;
    const clean = urls.filter((u) => u.length > 0);
    let cachedCount = 0;

    for (let i = 0; i < clean.length; i += concurrency) {
      if (options.signal?.aborted) break;

      const stats = await this.getCacheStats().catch(() => null);
      if (stats && stats.totalBytes >= maxBytes * 0.92) {
        // Reserve remaining headroom for user-opened medium/large gallery views
        break;
      }

      await waitForListIdle(options.signal);
      if (options.signal?.aborted) break;
      const batch = clean.slice(i, i + concurrency);
      const settled = await Promise.allSettled(
        batch.map((u) => this.ensureCached(u, 'thumb', maxBytes))
      );
      for (const outcome of settled) {
        if (outcome.status === 'fulfilled' && outcome.value !== null) {
          cachedCount += 1;
        }
      }
      options.onProgress?.(cachedCount, clean.length);
    }

    return { cachedCount };
  },

  async getCacheStats(): Promise<CacheStats> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ totalBytes: number | null; entryCount: number }>(
      'SELECT SUM(bytes) as totalBytes, COUNT(*) as entryCount FROM cached_images'
    );
    return {
      totalBytes: row?.totalBytes ?? 0,
      maxBytes: ENV.imageCacheMaxBytes,
      entryCount: row?.entryCount ?? 0,
    };
  },

  async clearCache(): Promise<void> {
    if (!DISK_CACHE_SUPPORTED) return;
    await enqueueAdmission(async () => {
      const db = await getDatabase();
      await queueWrite(() => db.runAsync('DELETE FROM cached_images'));
      try {
        const dir = new Directory(Paths.cache, CACHE_DIR_NAME);
        if (dir.exists) {
          dir.delete();
        }
      } catch {
        // ignore
      }
    });
  },
};
