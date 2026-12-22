import { fetchAllBreedsPaginated, fetchBreedById, fetchGroups } from '../api/dogApi';
import { toBreedSummary } from '../api/mappers';
import { BreedDetail, SyncMetadata } from '../api/types';
import { ENV } from '../config/env';
import { breedRepository } from '../db/breedRepository';
import { useBreedStore } from '../store/useBreedStore';
import { imageCacheService } from './imageCache';

let activeSyncPromise: Promise<SyncMetadata> | null = null;
let activeWarmPromise: Promise<void> | null = null;

export const syncEngine = {
  /**
   * Immediately loads cached groups, breed summaries, and sync metadata from SQLite
   * so the app reaches interactive state in <3s even when offline.
   * Recovers cleanly from interrupted `syncing` states and isolates optional cache stats.
   */
  async hydrateFromLocalCache(): Promise<{ breedCount: number; syncMeta: SyncMetadata }> {
    const [groups, summaries, rawSyncMeta] = await Promise.all([
      breedRepository.getAllGroups(),
      breedRepository.getAllBreedSummaries(),
      breedRepository.getSyncMetadata(),
    ]);

    let syncMeta = rawSyncMeta;
    if (rawSyncMeta.status === 'syncing') {
      syncMeta = {
        ...rawSyncMeta,
        status: summaries.length > 0 ? 'partial' : 'error',
        lastError: rawSyncMeta.lastError ?? 'Previous sync was interrupted before completion.',
      };
      await breedRepository.saveSyncMetadata(syncMeta).catch(() => undefined);
    }

    const defaultStats = {
      totalBytes: 0,
      maxBytes: ENV.imageCacheMaxBytes,
      entryCount: 0,
    };
    const cacheStats = await imageCacheService.getCacheStats().catch(() => defaultStats);

    const store = useBreedStore.getState();
    store.setStorageError(null);
    store.setGroups(groups);
    store.setGroupWarning(groups.length === 0 && summaries.length > 0
      ? 'Group labels unavailable' : null);
    store.setBreeds(summaries);
    store.setSyncMeta(syncMeta);
    store.setCacheStats(cacheStats);
    store.setHydrated(true);

    return { breedCount: summaries.length, syncMeta };
  },

  /**
   * Checks whether cached data is empty, interrupted/incomplete, or older than freshness threshold.
   */
  isSyncNeeded(syncMeta: SyncMetadata, breedCount: number): boolean {
    if (breedCount === 0) return true;
    if (
      syncMeta.status === 'syncing' ||
      syncMeta.status === 'partial' ||
      syncMeta.status === 'error'
    ) {
      return true;
    }
    if (syncMeta.totalExpected > 0 && breedCount < syncMeta.totalExpected) {
      return true;
    }
    if (syncMeta.lastSyncedAt === null) return true;
    return Date.now() - syncMeta.lastSyncedAt > ENV.syncStaleMs;
  },

  async repairGroups(signal?: AbortSignal): Promise<void> {
    const store = useBreedStore.getState();
    if (signal?.aborted || !store.isOnline || (store.groupIds.length && !store.groupWarning)) return;
    try {
      const groups = await fetchGroups(signal);
      if (signal?.aborted) return;
      await breedRepository.upsertGroups(groups);
      store.setGroups(groups);
      store.setBreeds(await breedRepository.getAllBreedSummaries());
      store.setGroupWarning(null);
    } catch {
      if (!signal?.aborted) store.setGroupWarning('Group labels unavailable. Pull to retry.');
    }
  },

  /**
   * Resumes background thumbnail warming for all uncached breeds within budget.
   */
  async warmRemainingThumbnails(signal?: AbortSignal): Promise<void> {
    if (activeWarmPromise) return activeWarmPromise;

    const run = async (): Promise<void> => {
      const store = useBreedStore.getState();
      if (!store.isOnline || signal?.aborted) return;

      try {
        await imageCacheService.removeMissingThumbnails();
        const [allUrls, uncachedUrls] = await Promise.all([
          breedRepository.getAllThumbnailUrls(),
          breedRepository.getUncachedThumbnailUrls(),
        ]);

        const total = allUrls.length;
        const alreadyCached = Math.max(0, total - uncachedUrls.length);
        store.setThumbWarming({
          cached: alreadyCached,
          total,
          active: uncachedUrls.length > 0,
        });

        if (uncachedUrls.length === 0) return;

        await imageCacheService.prefetchThumbnails(uncachedUrls, {
          signal,
          onProgress: (cached) => {
            store.setThumbWarming({
              cached: Math.min(total, alreadyCached + cached),
              total,
              active: cached < uncachedUrls.length && !signal?.aborted,
            });
          },
        });

        const [remainingAfter, statsAfter] = await Promise.all([
          breedRepository.getUncachedThumbnailUrls(),
          imageCacheService.getCacheStats().catch(() => store.cacheStats),
        ]);
        store.setCacheStats(statsAfter);
        store.setThumbWarming({
          cached: Math.max(0, total - remainingAfter.length),
          total,
          active: false,
        });
      } catch {
        store.setThumbWarming({
          ...useBreedStore.getState().thumbWarming,
          active: false,
        });
      }
    };

    activeWarmPromise = run().finally(() => {
      activeWarmPromise = null;
    });

    return activeWarmPromise;
  },

  /**
   * Synchronizes all 6 pages of breeds (283 records) and 9 groups with incremental
   * SQLite persistence, completeness verification, retired-breed reconciliation,
   * and graceful partial-failure / group-failure fallback.
   */
  async syncAll(options: { force?: boolean; signal?: AbortSignal } = {}): Promise<SyncMetadata> {
    if (activeSyncPromise) return activeSyncPromise;

    const run = async (): Promise<SyncMetadata> => {
      const store = useBreedStore.getState();
      const prevMeta = store.syncMeta;

      let existingCount = store.breedIds.length;
      let cachedGroups = Object.values(store.groupsById);
      try {
        existingCount = await breedRepository.getBreedCount();
        cachedGroups = await breedRepository.getAllGroups();
      } catch (storageErr: unknown) {
        const msg =
          storageErr instanceof Error ? storageErr.message : 'Local database read failed';
        store.setStorageError(msg);
        return prevMeta;
      }

      if (!options.force && !this.isSyncNeeded(prevMeta, existingCount)) {
        void this.repairGroups(options.signal);
        void this.warmRemainingThumbnails(options.signal);
        return prevMeta;
      }

      const startingMeta: SyncMetadata = {
        ...prevMeta,
        status: 'syncing',
        pagesFetched: 0,
        lastError: null,
      };
      store.setSyncMeta(startingMeta);
      store.setGroupWarning(null);
      await breedRepository.saveSyncMetadata(startingMeta).catch(() => undefined);

      let pagesWritten = 0;
      let latestTotalExpected = prevMeta.totalExpected || 283;
      let latestTotalPages = prevMeta.totalPages || 6;

      try {
        const result = await fetchAllBreedsPaginated({
          initialGroups: cachedGroups,
          signal: options.signal,
          onPage: async (progress) => {
            pagesWritten += 1;
            latestTotalExpected = progress.totalRecords;
            latestTotalPages = progress.totalPages;

            await breedRepository.upsertBreedsBatch(progress.breedsInPage);
            const summaries = progress.breedsInPage.map(toBreedSummary);
            store.upsertBreeds(summaries);
            if (progress.incompleteBreeds.length > 0) {
              await breedRepository.upsertBreedsBatch(progress.incompleteBreeds, { insertOnly: true });
              store.setBreeds(await breedRepository.getAllBreedSummaries());
            }

            const progressMeta: SyncMetadata = {
              lastSyncedAt: prevMeta.lastSyncedAt,
              status: 'syncing',
              totalExpected: progress.totalRecords,
              totalSynced: await breedRepository.getBreedCount(),
              pagesFetched: pagesWritten,
              totalPages: progress.totalPages,
              lastError: null,
            };
            store.setSyncMeta(progressMeta);
          },
        });

        if (result.groups.length > 0 && !result.groupWarning) {
          await breedRepository.upsertGroups(result.groups);
          store.setGroups(result.groups);
        }
        store.setGroupWarning(result.groupWarning);

        if (result.isComplete) {
          await breedRepository.reconcileRemovedBreeds(result.uniqueBreedIds);
          const refreshedSummaries = await breedRepository.getAllBreedSummaries();
          store.setBreeds(refreshedSummaries);
        }

        const totalSynced = result.isComplete
          ? result.uniqueBreedIds.size
          : await breedRepository.getBreedCount();
        const now = Date.now();

        const finalMeta: SyncMetadata = {
          // Only advance lastSyncedAt on a verified complete run
          lastSyncedAt: result.isComplete ? now : prevMeta.lastSyncedAt,
          status: result.isComplete ? 'success' : totalSynced > 0 ? 'partial' : 'error',
          totalExpected: result.totalRecords || latestTotalExpected,
          totalSynced,
          pagesFetched: result.pagesFetched,
          totalPages: result.totalPages || latestTotalPages,
          lastError: result.partialError,
        };

        await breedRepository.saveSyncMetadata(finalMeta);
        store.setSyncMeta(finalMeta);

        // Warm all uncached thumbnails within budget in the background
        void this.warmRemainingThumbnails(options.signal);

        return finalMeta;
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unable to reach Dog API';
        const totalSynced = await breedRepository.getBreedCount().catch(() => existingCount);
        const errorMeta: SyncMetadata = {
          lastSyncedAt: prevMeta.lastSyncedAt,
          status: totalSynced > 0 ? 'partial' : 'error',
          totalExpected: latestTotalExpected,
          totalSynced,
          pagesFetched: pagesWritten,
          totalPages: latestTotalPages,
          lastError: message,
        };
        await breedRepository.saveSyncMetadata(errorMeta).catch(() => undefined);
        store.setSyncMeta(errorMeta);
        return errorMeta;
      }
    };

    activeSyncPromise = run().finally(() => {
      activeSyncPromise = null;
    });

    return activeSyncPromise;
  },

  async refreshBreedDetail(breedId: string, signal?: AbortSignal): Promise<BreedDetail> {
    const groups = await breedRepository.getAllGroups();
    const groupsById = new Map(groups.map((g) => [g.id, g]));
    const fresh = await fetchBreedById(breedId, groupsById, signal);
    await breedRepository.upsertBreedsBatch([fresh]);
    useBreedStore.getState().upsertBreeds([toBreedSummary(fresh)]);
    return fresh;
  },
};
