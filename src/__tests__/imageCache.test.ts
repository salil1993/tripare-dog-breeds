import { Platform } from 'react-native';
import {
  CachedImageRecord,
  computeEvictionCandidates,
  hashUrlToFilename,
  imageCacheService,
  noteListScroll,
} from '../services/imageCache';

const mockFileStore = new Map<string, { size: number }>();

jest.mock('expo-file-system', () => {
  class MockDirectory {
    readonly uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get exists(): boolean {
      return true;
    }
    create(): void {}
    delete(): void {
      mockFileStore.clear();
    }
  }

  class MockFile {
    readonly uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get exists(): boolean {
      return mockFileStore.has(this.uri);
    }
    info() {
      const entry = mockFileStore.get(this.uri);
      return { exists: Boolean(entry), size: entry?.size ?? 0 };
    }
    delete(): void {
      mockFileStore.delete(this.uri);
    }
    static downloadSizes = new Map<string, number>();
    static async downloadFileAsync(url: string, dest: MockFile): Promise<MockFile> {
      // Simulate realistic async network I/O boundary so concurrent calls interleave
      await new Promise((r) => setTimeout(r, 15));
      const size = MockFile.downloadSizes.get(url) ?? 1024;
      mockFileStore.set(dest.uri, { size });
      return dest;
    }
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { cache: 'file:///mock-cache' },
  };
});

interface MockDbRow {
  url: string;
  local_path: string;
  variant: string;
  bytes: number;
  last_accessed_at: number;
  created_at: number;
}

const mockScan = jest.fn();
const mockCachedRows = new Map<string, MockDbRow>();

jest.mock('../db/database', () => {
  const executeQuery = (sql: string, params: unknown[] = []) => {
    if (sql.includes('SELECT url, local_path, variant, bytes') && sql.includes('WHERE url = ?')) {
      const row = mockCachedRows.get(String(params[0]));
      return row ?? null;
    }
    if (sql.includes('SELECT url, local_path, variant, bytes')) {
      mockScan();
      return [...mockCachedRows.values()].filter((row) => row.url !== params[0]);
    }
    if (sql.includes('SUM(bytes) as totalBytes')) {
      let totalBytes = 0;
      for (const r of mockCachedRows.values()) if (r.url !== params[0]) totalBytes += r.bytes;
      return { totalBytes: mockCachedRows.size > 0 ? totalBytes : null, entryCount: mockCachedRows.size };
    }
    if (sql.startsWith('DELETE FROM cached_images WHERE url = ?')) {
      mockCachedRows.delete(String(params[0]));
      return { changes: 1 };
    }
    if (sql.startsWith('DELETE FROM cached_images')) {
      mockCachedRows.clear();
      return { changes: 1 };
    }
    if (sql.startsWith('INSERT INTO cached_images')) {
      const [url, localPath, variant, bytes, lastAccessedAt, createdAt] = params as [
        string,
        string,
        string,
        number,
        number,
        number,
      ];
      mockCachedRows.set(url, {
        url,
        local_path: localPath,
        variant,
        bytes,
        last_accessed_at: lastAccessedAt,
        created_at: createdAt,
      });
      return { changes: 1 };
    }
    if (sql.startsWith('UPDATE cached_images SET last_accessed_at')) {
      const row = mockCachedRows.get(String(params[1]));
      if (row) row.last_accessed_at = Number(params[0]);
      return { changes: 1 };
    }
    return null;
  };

  interface MockDb {
    getAllAsync: (sql: string, params?: unknown[]) => Promise<unknown>;
    getFirstAsync: (sql: string, params?: unknown[]) => Promise<unknown>;
    runAsync: (sql: string, params?: unknown[]) => Promise<unknown>;
    prepareAsync: (sql: string) => Promise<{
      executeAsync: (params: unknown[]) => Promise<unknown>;
      finalizeAsync: () => Promise<void>;
    }>;
    withExclusiveTransactionAsync: (fn: (txn: MockDb) => Promise<void>) => Promise<void>;
  }

  const mockDb: MockDb = {
    getAllAsync: async (sql: string, params?: unknown[]) => executeQuery(sql, params),
    getFirstAsync: async (sql: string, params?: unknown[]) => executeQuery(sql, params),
    runAsync: async (sql: string, params?: unknown[]) => executeQuery(sql, params),
    prepareAsync: async (sql: string) => ({
      executeAsync: async (params: unknown[]) => executeQuery(sql, params),
      finalizeAsync: async () => undefined,
    }),
    withExclusiveTransactionAsync: async (fn: (txn: MockDb) => Promise<void>) => {
      await fn(mockDb);
    },
  };

  return {
    getDatabase: async () => mockDb,
    resetDatabaseConnection: () => undefined,
  };
});

describe('Bounded LRU image cache', () => {
  const { File } = jest.requireMock('expo-file-system') as {
    File: { downloadSizes: Map<string, number> };
  };

  beforeEach(() => {
    mockFileStore.clear();
    mockCachedRows.clear();
    File.downloadSizes.clear();
  });

  it('reads only aggregate usage until eviction is needed', async () => {
    mockScan.mockClear();
    await imageCacheService.ensureCached('a', 'thumb', 2048);
    await imageCacheService.ensureCached('b', 'thumb', 2048);
    expect(mockScan).not.toHaveBeenCalled();
    await imageCacheService.ensureCached('c', 'thumb', 2048);
    expect(mockScan).toHaveBeenCalledTimes(1);
  });

  it('pauses background batches during scroll and resumes two at a time', async () => {
    jest.useFakeTimers();
    const request = jest.spyOn(imageCacheService, 'ensureCached');
    try {
      noteListScroll();
      const warming = imageCacheService.prefetchThumbnails(['a', 'b', 'c']);
      await jest.advanceTimersByTimeAsync(200);
      noteListScroll();
      await jest.advanceTimersByTimeAsync(249);
      expect(request).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(request).toHaveBeenCalledTimes(2);
      noteListScroll();
      await jest.advanceTimersByTimeAsync(200);
      expect(request).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(100);
      expect(await warming).toEqual({ cachedCount: 3 });
    } finally {
      request.mockRestore();
      jest.useRealTimers();
    }
  });

  it('honors cancellation while waiting for scrolling to stop', async () => {
    jest.useFakeTimers();
    try {
      const controller = new AbortController();
      noteListScroll();
      const warming = imageCacheService.prefetchThumbnails(['a'], { signal: controller.signal });
      await jest.advanceTimersByTimeAsync(50);
      controller.abort();
      await jest.advanceTimersByTimeAsync(250);
      expect(await warming).toEqual({ cachedCount: 0 });
      expect(mockFileStore.size).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('removes stale records after the OS purges a thumbnail', async () => {
    await imageCacheService.ensureCached('thumb-a', 'thumb');
    mockFileStore.clear();
    await imageCacheService.removeMissingThumbnails();
    expect(mockCachedRows.size).toBe(0);
  });

  it('counts only successful downloads in thumbnail progress', async () => {
    const progress = jest.fn();
    File.downloadSizes.set('oversized', 2048);
    await imageCacheService.prefetchThumbnails(['ok', 'oversized'], {
      maxBytes: 1024, onProgress: progress,
    });
    expect(progress).toHaveBeenCalledWith(1, 2);
  });

  it('generates deterministic filenames per URL', () => {
    const a = hashUrlToFilename('https://images.dogapi.dog/abc');
    const b = hashUrlToFilename('https://images.dogapi.dog/abc');
    const c = hashUrlToFilename('https://images.dogapi.dog/xyz');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a.endsWith('.img')).toBe(true);
  });

  it('evicts large/url variants before thumbnails in LRU order to respect byte limit', () => {
    const entries: CachedImageRecord[] = [
      {
        url: 'https://img/thumb-old',
        localPath: '/cache/thumb-old.img',
        variant: 'thumb',
        bytes: 300,
        lastAccessedAt: 10,
        createdAt: 10,
      },
      {
        url: 'https://img/large-new',
        localPath: '/cache/large-new.img',
        variant: 'large',
        bytes: 600,
        lastAccessedAt: 90,
        createdAt: 90,
      },
      {
        url: 'https://img/medium-mid',
        localPath: '/cache/medium-mid.img',
        variant: 'medium',
        bytes: 400,
        lastAccessedAt: 50,
        createdAt: 50,
      },
    ];

    const victims = computeEvictionCandidates(entries, 300, 1000);
    expect(victims.map((v) => v.url)).toEqual(['https://img/large-new']);
  });

  it('rejects a 51 MiB download against a 50 MiB cap without evicting existing cached files', async () => {
    const mib = 1024 * 1024;
    const cap50 = 50 * mib;
    File.downloadSizes.set('https://img/thumb-keep', 2 * mib);
    File.downloadSizes.set('https://img/oversized-51', 51 * mib);

    const keptUri = await imageCacheService.ensureCached('https://img/thumb-keep', 'thumb', cap50);
    expect(keptUri).not.toBeNull();

    const oversizedUri = await imageCacheService.ensureCached(
      'https://img/oversized-51',
      'large',
      cap50
    );
    expect(oversizedUri).toBeNull();

    const stats = await imageCacheService.getCacheStats();
    expect(stats.entryCount).toBe(1);
    expect(stats.totalBytes).toBe(2 * mib);
    expect(mockFileStore.size).toBe(1);
  });

  it('serializes concurrent 4 MiB additions against a 45 MiB cache so total never exceeds 50 MiB', async () => {
    const mib = 1024 * 1024;
    const cap50 = 50 * mib;

    // Seed 9 x 5 MiB = 45 MiB existing entries
    for (let i = 0; i < 9; i++) {
      const url = `https://img/seed-${i}`;
      File.downloadSizes.set(url, 5 * mib);
      await imageCacheService.ensureCached(url, 'large', cap50);
    }

    const beforeStats = await imageCacheService.getCacheStats();
    expect(beforeStats.totalBytes).toBe(45 * mib);

    File.downloadSizes.set('https://img/concurrent-a', 4 * mib);
    File.downloadSizes.set('https://img/concurrent-b', 4 * mib);

    const [uriA, uriB] = await Promise.all([
      imageCacheService.ensureCached('https://img/concurrent-a', 'medium', cap50),
      imageCacheService.ensureCached('https://img/concurrent-b', 'medium', cap50),
    ]);

    expect(uriA).not.toBeNull();
    expect(uriB).not.toBeNull();

    const afterStats = await imageCacheService.getCacheStats();
    expect(afterStats.totalBytes).toBeLessThanOrEqual(cap50);
    expect(mockFileStore.size).toBe(afterStats.entryCount);
  });
});

describe('image cache on web', () => {
  it('skips the file cache so images load from their URLs', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'web');
    const { File } = jest.requireMock('expo-file-system');
    const download = jest.spyOn(File, 'downloadFileAsync');
    try {
      await expect(
        imageCacheService.ensureCached('https://example.com/web.jpg', 'thumb')
      ).resolves.toBeNull();
      await expect(
        imageCacheService.prefetchThumbnails(['https://example.com/web.jpg'])
      ).resolves.toEqual({ cachedCount: 0 });
      expect(download).not.toHaveBeenCalled();
    } finally {
      download.mockRestore();
      os.restore();
    }
  });
});
