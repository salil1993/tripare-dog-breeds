import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useBreedDetail } from '../hooks/useBreedDetail';
import { render, fireEvent, act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { BreedDetail, BreedGroup, SyncMetadata } from '../api/types';
import { useFilteredBreeds } from '../hooks/useFilteredBreeds';
import { DEFAULT_FILTERS } from '../utils/filtering';
import { BreedListScreen } from '../screens/BreedListScreen';
import { BootstrapProvider } from '../hooks/BootstrapContext';
import { runBootstrapAndSync } from '../hooks/useNetworkSync';
import { breedRepository } from '../db/breedRepository';
import { imageCacheService } from '../services/imageCache';
import { syncEngine } from '../services/syncEngine';
import { useBreedStore } from '../store/useBreedStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  addEventListener: jest.fn(() => () => undefined),
}));

const makeBreedDto = (id: string, name: string, thumbUrl: string | null = `https://img/${id}.jpg`) => ({
  id,
  type: 'breed',
  attributes: {
    name, description: 'Dog', life: {}, male_height: {}, female_height: {},
    hypoallergenic: false, origin: {}, coat: {}, traits: {}, other_names: [],
    recognized_by: [], sources: [],
    male_weight: { min: 10, max: 15 },
    female_weight: { min: 9, max: 14 },
    images: thumbUrl
      ? [{ id: `img-${id}`, thumb: thumbUrl, medium: thumbUrl, large: thumbUrl, url: thumbUrl }]
      : [],
  },
  relationships: { group: { data: { id: 'g1', type: 'group' } } },
});

const makeDetail = (id: string, name: string, thumbUrl: string | null = `https://img/${id}.jpg`): BreedDetail => ({
  id,
  name,
  groupId: 'g1',
  groupName: 'Sporting Group',
  sizeBand: 'medium',
  avgWeightKg: 12,
  coatLength: 'short',
  coatType: 'smooth',
  hypoallergenic: false,
  thumbUrl,
  mediumUrl: thumbUrl,
  lifeSpanLabel: '12–14 yrs',
  weightLabel: '10–15 kg',
  temperamentPreview: ['loyal'],
  temperamentTags: ['loyal'],
  goodWithChildren: 4,
  goodWithDogs: 4,
  goodWithStrangers: 3,
  energy: 4,
  apartmentFriendly: 3,
  trainability: 4,
  searchText: name.toLowerCase(),
  description: null,
  life: { min: 12, max: 14 },
  maleWeight: { min: 10, max: 15 },
  femaleWeight: { min: 9, max: 14 },
  maleHeight: { min: 45, max: 55 },
  femaleHeight: { min: 43, max: 52 },
  origin: { era: null, region: null, country: null },
  coat: { type: 'smooth', length: 'short', colors: [] },
  traits: {
    energy: 4,
    barking: 2,
    drooling: 1,
    grooming: 2,
    shedding: 3,
    trainability: 4,
    goodWithDogs: 4,
    exerciseMinutes: 45,
    apartmentFriendly: 3,
    goodWithChildren: 4,
    goodWithStrangers: 3,
    temperament: ['loyal'],
  },
  otherNames: [],
  recognizedBy: [],
  sources: [],
  images: [],
  updatedAt: 1000,
});

describe('SyncEngine, startup recovery, and reconciliation', () => {
  const originalFetch = globalThis.fetch;

  let storedGroups: BreedGroup[];
  let storedBreeds: Map<string, BreedDetail>;
  let storedSyncMeta: SyncMetadata;
  let cachedThumbs: Set<string>;

  beforeEach(() => {
    storedGroups = [{ id: 'g1', name: 'Sporting Group', breedIds: [] }];
    storedBreeds = new Map();
    cachedThumbs = new Set();
    storedSyncMeta = {
      lastSyncedAt: null,
      status: 'idle',
      totalExpected: 283,
      totalSynced: 0,
      pagesFetched: 0,
      totalPages: 6,
      lastError: null,
    };

    useBreedStore.setState({
      hydrated: false,
      storageError: null,
      groupWarning: null,
      isOnline: true,
      groupsById: {},
      groupIds: [],
      breedsById: {},
      breedIds: [],
      syncMeta: storedSyncMeta,
      thumbWarming: { cached: 0, total: 0, active: false },
    });

    jest.spyOn(breedRepository, 'getAllGroups').mockImplementation(async () => storedGroups);
    jest.spyOn(breedRepository, 'upsertGroups').mockImplementation(async (groups) => {
      storedGroups = [...groups];
    });
    jest.spyOn(breedRepository, 'upsertBreedsBatch').mockImplementation(async (breeds, options) => {
      for (const b of breeds) {
        if (!options?.insertOnly || !storedBreeds.has(b.id)) storedBreeds.set(b.id, b);
      }
    });
    jest.spyOn(breedRepository, 'getAllBreedSummaries').mockImplementation(async () =>
      [...storedBreeds.values()]
    );
    jest.spyOn(breedRepository, 'getBreedCount').mockImplementation(async () => storedBreeds.size);
    jest.spyOn(breedRepository, 'reconcileRemovedBreeds').mockImplementation(async (validIds) => {
      let deleted = 0;
      for (const id of [...storedBreeds.keys()]) {
        if (!validIds.has(id)) {
          storedBreeds.delete(id);
          deleted += 1;
        }
      }
      return deleted;
    });
    jest.spyOn(breedRepository, 'getSyncMetadata').mockImplementation(async () => storedSyncMeta);
    jest.spyOn(breedRepository, 'saveSyncMetadata').mockImplementation(async (meta) => {
      storedSyncMeta = meta;
    });
    jest.spyOn(breedRepository, 'getAllThumbnailUrls').mockImplementation(async () =>
      [...storedBreeds.values()].map((b) => b.thumbUrl).filter((u): u is string => Boolean(u))
    );
    jest.spyOn(breedRepository, 'getUncachedThumbnailUrls').mockImplementation(async () =>
      [...storedBreeds.values()]
        .map((b) => b.thumbUrl)
        .filter((u): u is string => Boolean(u))
        .filter((u) => !cachedThumbs.has(u))
    );
    jest.spyOn(imageCacheService, 'getCacheStats').mockResolvedValue({
      totalBytes: 0,
      maxBytes: 50 * 1024 * 1024,
      entryCount: 0,
    });
    jest.spyOn(imageCacheService, 'removeMissingThumbnails').mockResolvedValue(undefined);
    jest.spyOn(imageCacheService, 'prefetchThumbnails').mockImplementation(async (urls, opts) => {
      let count = 0;
      for (const u of urls) {
        cachedThumbs.add(u);
        count += 1;
        opts?.onProgress?.(count, urls.length);
      }
      return { cachedCount: count };
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('shows a failed refresh without replacing cached details and recovers on retry', async () => {
    const client = new QueryClient();
    const original = makeDetail('1', 'Cached Dog');
    jest.spyOn(breedRepository, 'getBreedDetailById').mockResolvedValue(original);
    const fresh = makeDetail('1', 'Fresh Dog');
    jest.spyOn(syncEngine, 'refreshBreedDetail')
      .mockRejectedValueOnce(new Error('Unexpected breed identity'))
      .mockResolvedValueOnce(fresh);
    const { result, unmount } = await renderHook(() => useBreedDetail('1'), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await waitFor(() => expect(result.current.refreshFailed).toBe(true));
    expect(result.current.data?.name).toBe('Cached Dog');
    await act(async () => result.current.refreshFromApi());
    await waitFor(() => expect(result.current.data?.name).toBe('Fresh Dog'));
    expect(result.current.refreshFailed).toBe(false);
    await unmount();
    client.clear();
  });

  it('retains the last good record and timestamp on a sparse catalog update', async () => {
    const original = makeDetail('1', 'Dog');
    storedBreeds.set('1', original);
    storedSyncMeta = { ...storedSyncMeta, lastSyncedAt: 123 };
    await syncEngine.hydrateFromLocalCache();
    globalThis.fetch = jest.fn(async (url: string) => ({
      ok: true,
      json: async () => url.includes('/groups')
        ? { data: [{ id: 'g1', attributes: { name: 'Sporting' } }] }
        : { data: [{ id: '1', attributes: { name: 'Dog' } }, { id: '2', attributes: { name: 'New' } }],
          meta: { pagination: { current: 1, records: 2 } } },
    })) as unknown as typeof fetch;
    const result = await syncEngine.syncAll({ force: true });
    expect(result).toMatchObject({ status: 'partial', lastSyncedAt: 123 });
    expect(storedBreeds.get('1')).toBe(original);
    expect(useBreedStore.getState().breedsById['2']?.name).toBe('New');
    expect(breedRepository.reconcileRemovedBreeds).not.toHaveBeenCalled();
  });

  it.each([
    ['wrong identity', makeBreedDto('2', 'Other')],
    ['name only', { id: '1', attributes: { name: 'Dog' } }],
    ['missing gallery', { ...makeBreedDto('1', 'Dog'),
      attributes: { ...makeBreedDto('1', 'Dog').attributes, images: undefined } }],
  ])('prevents a detail write for %s', async (_, data) => {
    globalThis.fetch = jest.fn(async () => ({
      ok: true, json: async () => ({ data }),
    })) as unknown as typeof fetch;
    await expect(syncEngine.refreshBreedDetail('1')).rejects.toThrow();
    expect(breedRepository.upsertBreedsBatch).not.toHaveBeenCalled();
    expect(useBreedStore.getState().breedIds).toEqual([]);
  });

  it('accepts an explicit empty gallery in a complete response', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: true, json: async () => ({ data: makeBreedDto('1', 'Dog', null) }),
    })) as unknown as typeof fetch;
    const fresh = await syncEngine.refreshBreedDetail('1');
    expect(fresh.images).toEqual([]);
    expect(storedBreeds.get('1')).toBe(fresh);
  });

  it('finds a page-six alias with active filters without requiring a scroll', async () => {
    const rows = Array.from({ length: 283 }, (_, i) => makeDetail(String(i), 'Dog'));
    const last = rows[282];
    if (!last) throw new Error('Missing last breed');
    last.searchText = 'dog rare alias';
    last.temperamentTags = ['rare'];
    useBreedStore.setState({ filters: {
      ...DEFAULT_FILTERS, searchQuery: 'rare alias', temperaments: ['rare'],
    } });
    useBreedStore.getState().setBreeds(rows.slice(0, 240));
    const { result, unmount } = await renderHook(() => useFilteredBreeds());
    expect(result.current.filteredCount).toBe(0);
    expect(result.current.popularTemperaments).toContain('rare');
    await act(async () => useBreedStore.getState().upsertBreeds(rows.slice(240)));
    expect(result.current.filteredCount).toBe(1);
    expect(result.current.items.at(-1)?.id).toBe('282');
    const items = result.current.items;
    await act(async () => useBreedStore.getState().setSearchQuery('another alias'));
    expect(result.current.items).toBe(items);
    await unmount();
    useBreedStore.setState({ filters: DEFAULT_FILTERS });
  });

  it.each([
    ['missing metadata', undefined],
    ['missing current', { last: 1, records: 48 }],
    ['wrong page', { current: 2, last: 2, records: 48 }],
    ['extra unique IDs', { current: 1, last: 1, records: 47 }],
    ['missing page count', { current: 1, next: 2, records: 283 }],
  ])('keeps the 283 cached breeds on %s', async (_, pagination) => {
    const page = Array.from({ length: 48 }, (unused, i) => makeBreedDto(String(i), 'Dog'));
    for (let i = 0; i < 283; i++) storedBreeds.set(String(i), makeDetail(String(i), 'Dog'));
    storedSyncMeta = { ...storedSyncMeta, lastSyncedAt: 123, status: 'success', totalSynced: 283 };
    await syncEngine.hydrateFromLocalCache();
    globalThis.fetch = jest.fn(async (url: string) => ({
      ok: true,
      json: async () => url.includes('/groups')
        ? { data: [{ id: 'g1', attributes: { name: 'Sporting' } }] }
        : { data: page, meta: { pagination } },
    })) as unknown as typeof fetch;
    const result = await syncEngine.syncAll({ force: true });
    expect(result.status).toBe('partial');
    expect(result.lastSyncedAt).toBe(123);
    expect(breedRepository.reconcileRemovedBreeds).not.toHaveBeenCalled();
    expect(storedBreeds.size).toBe(283);
  });

  it('rejects inconsistent page totals even when all expected IDs arrive', async () => {
    globalThis.fetch = jest.fn(async (url: string) => {
      const first = url.includes('number%5D=1');
      return {
        ok: true,
        json: async () => url.includes('/groups') ? { data: [] } : {
          data: [makeBreedDto(first ? '1' : '2', 'Dog')],
          meta: { pagination: first ? { current: 1, last: 2, next: 2, records: 2 }
            : { current: 2, records: 3 } },
        },
      };
    }) as unknown as typeof fetch;
    const result = await syncEngine.syncAll({ force: true });
    expect(result.status).toBe('partial');
    expect(breedRepository.reconcileRemovedBreeds).not.toHaveBeenCalled();
  });

  it('repairs empty group labels without fetching breeds again', async () => {
    storedGroups = [];
    const responses = [
      { data: [] },
      { data: [makeBreedDto('1', 'Dog')], meta: { pagination: { current: 1, records: 1 } } },
      { data: [{ id: 'g1', attributes: { name: 'Sporting' } }] },
    ];
    globalThis.fetch = jest.fn(async () => ({
      ok: true, json: async () => responses.shift(),
    })) as unknown as typeof fetch;
    expect((await syncEngine.syncAll({ force: true })).status).toBe('success');
    expect(useBreedStore.getState().groupWarning).toBeTruthy();
    await syncEngine.repairGroups();
    expect(useBreedStore.getState().groupIds).toEqual(['g1']);
    expect(useBreedStore.getState().groupWarning).toBeNull();
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps cached results usable when reachability fails', async () => {
    storedBreeds.set('1', makeDetail('1', 'Dog'));
    (NetInfo.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network unavailable'));
    await runBootstrapAndSync();
    expect(useBreedStore.getState()).toMatchObject({
      storageError: null, hydrated: true, isOnline: false, breedIds: ['1'],
    });
  });

  it('does not claim all thumbnails are cached if final verification fails', async () => {
    storedBreeds.set('1', makeDetail('1', 'Dog'));
    jest.mocked(breedRepository.getUncachedThumbnailUrls)
      .mockResolvedValueOnce(['thumb']).mockRejectedValueOnce(new Error('busy'));
    jest.mocked(imageCacheService.prefetchThumbnails).mockResolvedValueOnce({ cachedCount: 0 });
    await syncEngine.warmRemainingThumbnails();
    expect(useBreedStore.getState().thumbWarming).toEqual({ cached: 0, total: 1, active: false });
  });

  it('preserves lastSyncedAt as null and avoids reconciling retired records on a partial/duplicate sync', async () => {
    storedBreeds.set('retired-1', makeDetail('retired-1', 'Retired Breed'));

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/groups')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [{ id: 'g1', type: 'group', attributes: { name: 'Sporting Group' } }],
          }),
        };
      }
      if (url.includes('page%5Bnumber%5D=1')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [makeBreedDto('b1', 'Labrador')],
            meta: { pagination: { current: 1, next: 2, last: 2, records: 2 } },
          }),
        };
      }
      // Duplicate ID b1 instead of b2
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [makeBreedDto('b1', 'Labrador')],
          meta: { pagination: { current: 2, next: null, last: 2, records: 2 } },
        }),
      };
    }) as unknown as typeof fetch;

    const result = await syncEngine.syncAll({ force: true });
    expect(result.status).toBe('partial');
    expect(result.lastSyncedAt).toBeNull();
    expect(storedBreeds.has('retired-1')).toBe(true);
  });

  it('advances lastSyncedAt and removes retired breeds only after a verified complete run', async () => {
    storedBreeds.set('retired-1', makeDetail('retired-1', 'Retired Breed'));
    storedSyncMeta = {
      lastSyncedAt: 1000,
      status: 'partial',
      totalExpected: 2,
      totalSynced: 1,
      pagesFetched: 1,
      totalPages: 2,
      lastError: 'Prev error',
    };

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/groups')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [{ id: 'g1', type: 'group', attributes: { name: 'Sporting Group' } }],
          }),
        };
      }
      if (url.includes('page%5Bnumber%5D=1')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [makeBreedDto('b1', 'Labrador')],
            meta: { pagination: { current: 1, next: 2, last: 2, records: 2 } },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [makeBreedDto('b2', 'Golden Retriever')],
          meta: { pagination: { current: 2, next: null, last: 2, records: 2 } },
        }),
      };
    }) as unknown as typeof fetch;

    const result = await syncEngine.syncAll({ force: true });
    expect(result.status).toBe('success');
    expect(result.lastSyncedAt).toBeGreaterThan(1000);
    expect(storedBreeds.has('retired-1')).toBe(false);
    expect(storedBreeds.size).toBe(2);
  });

  it('recovers interrupted syncing status on restart and requires repair within freshness window', async () => {
    storedBreeds.set('b1', makeDetail('b1', 'Labrador'));
    storedSyncMeta = {
      lastSyncedAt: Date.now() - 60_000, // within 1-hour freshness window
      status: 'syncing',
      totalExpected: 283,
      totalSynced: 1,
      pagesFetched: 1,
      totalPages: 6,
      lastError: null,
    };

    const { syncMeta, breedCount } = await syncEngine.hydrateFromLocalCache();
    expect(syncMeta.status).toBe('partial');
    expect(syncEngine.isSyncNeeded(syncMeta, breedCount)).toBe(true);
    expect(storedSyncMeta.status).toBe('partial');
  });

  it('isolates optional cache stats failure and exposes visible retry recovery on storage failure', async () => {
    jest.spyOn(imageCacheService, 'getCacheStats').mockRejectedValueOnce(new Error('Cache table busy'));
    storedBreeds.set('b1', makeDetail('b1', 'Labrador'));
    await syncEngine.hydrateFromLocalCache();
    expect(useBreedStore.getState().hydrated).toBe(true);
    expect(useBreedStore.getState().breedIds).toEqual(['b1']);

    // Now inject storage failure on startup
    jest.spyOn(breedRepository, 'getAllGroups').mockRejectedValueOnce(new Error('SQLite disk error'));
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
    });

    await runBootstrapAndSync();
    expect(useBreedStore.getState().storageError).toBe('SQLite disk error');
    expect(useBreedStore.getState().hydrated).toBe(true);

    const retryMock = jest.fn(async () => {
      await runBootstrapAndSync();
    });

    const { getByText } = await render(
      <BootstrapProvider value={{ retryBootstrap: retryMock }}>
        <BreedListScreen />
      </BootstrapProvider>
    );

    expect(getByText('Local Storage Unavailable')).toBeTruthy();
    await fireEvent.press(getByText('Retry Storage'));
    expect(retryMock).toHaveBeenCalledTimes(1);
    expect(useBreedStore.getState().storageError).toBeNull();
    expect(useBreedStore.getState().breedIds).toEqual(['b1']);
  });

  it('warms thumbnails beyond the first 60 breeds for offline late-list coverage', async () => {
    for (let i = 1; i <= 85; i++) {
      storedBreeds.set(`b-${i}`, makeDetail(`b-${i}`, `Breed ${i}`, `https://img/b-${i}.jpg`));
    }
    storedSyncMeta = {
      lastSyncedAt: Date.now(),
      status: 'success',
      totalExpected: 85,
      totalSynced: 85,
      pagesFetched: 2,
      totalPages: 2,
      lastError: null,
    };

    useBreedStore.setState({ isOnline: true });
    await syncEngine.warmRemainingThumbnails();

    expect(cachedThumbs.size).toBe(85);
    expect(cachedThumbs.has('https://img/b-85.jpg')).toBe(true);
    expect(useBreedStore.getState().thumbWarming).toEqual({
      cached: 85,
      total: 85,
      active: false,
    });
  });
});
