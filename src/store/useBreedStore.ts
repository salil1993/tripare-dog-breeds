import { create } from 'zustand';
import {
  BreedFilters,
  BreedGroup,
  BreedSummary,
  CoatLengthFilter,
  SizeBand,
  SyncMetadata,
  ThumbWarmingStatus,
  TraitThresholdFilter,
} from '../api/types';
import { CacheStats } from '../services/imageCache';
import { ENV } from '../config/env';
import { DEFAULT_FILTERS } from '../utils/filtering';

export type ThemePreference = 'system' | 'light' | 'dark';

interface BreedState {
  hydrated: boolean;
  storageError: string | null;
  groupWarning: string | null;
  isOnline: boolean;
  themePreference: ThemePreference;
  groupsById: Record<string, BreedGroup>;
  groupIds: string[];
  breedsById: Record<string, BreedSummary>;
  breedIds: string[];
  filters: BreedFilters;
  syncMeta: SyncMetadata;
  cacheStats: CacheStats;
  thumbWarming: ThumbWarmingStatus;

  setHydrated: (hydrated: boolean) => void;
  setStorageError: (error: string | null) => void;
  setGroupWarning: (warning: string | null) => void;
  setOnline: (online: boolean) => void;
  setThemePreference: (pref: ThemePreference) => void;
  setGroups: (groups: readonly BreedGroup[]) => void;
  setBreeds: (breeds: readonly BreedSummary[]) => void;
  upsertBreeds: (breeds: readonly BreedSummary[]) => void;
  setSyncMeta: (meta: SyncMetadata) => void;
  setCacheStats: (stats: CacheStats) => void;
  setThumbWarming: (status: ThumbWarmingStatus) => void;

  setSearchQuery: (query: string) => void;
  toggleGroupFilter: (groupId: string) => void;
  toggleSizeBandFilter: (band: Exclude<SizeBand, 'unknown'>) => void;
  toggleCoatFilter: (coat: CoatLengthFilter) => void;
  setHypoallergenicFilter: (value: BreedFilters['hypoallergenic']) => void;
  toggleTemperamentFilter: (tag: string) => void;
  setTraitThreshold: (
    trait: TraitThresholdFilter['trait'],
    minScore: number | null
  ) => void;
  clearFilters: () => void;
}

const toggleInArray = <T extends string>(arr: readonly T[], value: T): T[] =>
  arr.includes(value) ? arr.filter((item) => item !== value) : [...arr, value];

export const useBreedStore = create<BreedState>((set) => ({
  hydrated: false,
  storageError: null,
  groupWarning: null,
  isOnline: true,
  themePreference: 'system',
  groupsById: {},
  groupIds: [],
  breedsById: {},
  breedIds: [],
  filters: DEFAULT_FILTERS,
  syncMeta: {
    lastSyncedAt: null,
    status: 'idle',
    totalExpected: 283,
    totalSynced: 0,
    pagesFetched: 0,
    totalPages: 6,
    lastError: null,
  },
  cacheStats: {
    totalBytes: 0,
    maxBytes: ENV.imageCacheMaxBytes,
    entryCount: 0,
  },
  thumbWarming: {
    cached: 0,
    total: 0,
    active: false,
  },

  setHydrated: (hydrated) => set({ hydrated }),
  setStorageError: (storageError) => set({ storageError }),
  setGroupWarning: (groupWarning) => set({ groupWarning }),
  setOnline: (isOnline) => set({ isOnline }),
  setThemePreference: (themePreference) => set({ themePreference }),

  setGroups: (groups) =>
    set(() => {
      const groupsById: Record<string, BreedGroup> = {};
      const groupIds: string[] = [];
      for (const g of groups) {
        groupsById[g.id] = g;
        groupIds.push(g.id);
      }
      return { groupsById, groupIds };
    }),

  setBreeds: (breeds) =>
    set(() => {
      const breedsById: Record<string, BreedSummary> = {};
      const breedIds: string[] = [];
      for (const b of breeds) {
        breedsById[b.id] = b;
        breedIds.push(b.id);
      }
      return { breedsById, breedIds };
    }),

  upsertBreeds: (breeds) =>
    set((state) => {
      const nextById: Record<string, BreedSummary> = { ...state.breedsById };
      const nextIds = [...state.breedIds];
      const existingSet = new Set(nextIds);
      for (const b of breeds) {
        nextById[b.id] = b;
        if (!existingSet.has(b.id)) {
          existingSet.add(b.id);
          nextIds.push(b.id);
        }
      }
      return { breedsById: nextById, breedIds: nextIds };
    }),

  setSyncMeta: (syncMeta) => set({ syncMeta }),
  setCacheStats: (cacheStats) => set({ cacheStats }),
  setThumbWarming: (thumbWarming) => set({ thumbWarming }),

  setSearchQuery: (searchQuery) =>
    set((state) => ({ filters: { ...state.filters, searchQuery } })),

  toggleGroupFilter: (groupId) =>
    set((state) => ({
      filters: {
        ...state.filters,
        groupIds: toggleInArray(state.filters.groupIds, groupId),
      },
    })),

  toggleSizeBandFilter: (band) =>
    set((state) => ({
      filters: {
        ...state.filters,
        sizeBands: toggleInArray(state.filters.sizeBands, band),
      },
    })),

  toggleCoatFilter: (coat) =>
    set((state) => ({
      filters: {
        ...state.filters,
        coatLengths: toggleInArray(state.filters.coatLengths, coat),
      },
    })),

  setHypoallergenicFilter: (hypoallergenic) =>
    set((state) => ({
      filters: { ...state.filters, hypoallergenic },
    })),

  toggleTemperamentFilter: (tag) =>
    set((state) => ({
      filters: {
        ...state.filters,
        temperaments: toggleInArray(state.filters.temperaments, tag),
      },
    })),

  setTraitThreshold: (trait, minScore) =>
    set((state) => {
      const remaining = state.filters.traitThresholds.filter((t) => t.trait !== trait);
      if (minScore === null) {
        return { filters: { ...state.filters, traitThresholds: remaining } };
      }
      return {
        filters: {
          ...state.filters,
          traitThresholds: [...remaining, { trait, minScore }],
        },
      };
    }),

  clearFilters: () =>
    set((state) => ({
      filters: {
        ...DEFAULT_FILTERS,
        searchQuery: state.filters.searchQuery,
      },
    })),
}));
