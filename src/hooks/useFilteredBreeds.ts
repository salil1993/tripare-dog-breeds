import { useMemo } from 'react';
import { BreedGroup, BreedSummary } from '../api/types';
import { useBreedStore } from '../store/useBreedStore';
import {
  BreedListItem,
  buildGroupedBreedList,
  countActiveFilters,
  extractPopularTemperaments,
} from '../utils/filtering';
import { useDebouncedValue } from './useDebouncedValue';

export interface FilteredBreedsResult {
  items: BreedListItem[];
  filteredCount: number;
  totalCount: number;
  activeFilterCount: number;
  groups: BreedGroup[];
  popularTemperaments: string[];
}

export const useFilteredBreeds = (): FilteredBreedsResult => {
  const breedsById = useBreedStore((s) => s.breedsById);
  const breedIds = useBreedStore((s) => s.breedIds);
  const groupsById = useBreedStore((s) => s.groupsById);
  const groupIds = useBreedStore((s) => s.groupIds);
  const filters = useBreedStore((s) => s.filters);

  const { groupIds: selectedGroups, sizeBands, coatLengths, hypoallergenic, temperaments, traitThresholds } = filters;
  const debouncedSearch = useDebouncedValue(filters.searchQuery, 200);

  const breeds = useMemo<BreedSummary[]>(() => {
    const list: BreedSummary[] = [];
    for (const id of breedIds) {
      const b = breedsById[id];
      if (b) list.push(b);
    }
    return list;
  }, [breedIds, breedsById]);

  const groups = useMemo<BreedGroup[]>(() => {
    const list: BreedGroup[] = [];
    for (const id of groupIds) {
      const g = groupsById[id];
      if (g) list.push(g);
    }
    return list;
  }, [groupIds, groupsById]);

  const popularTemperaments = useMemo(
    () => [...new Set([...extractPopularTemperaments(breeds, 18), ...temperaments])],
    [breeds, temperaments]
  );

  const effectiveFilters = useMemo(
    () => ({
      groupIds: selectedGroups, sizeBands, coatLengths, hypoallergenic, temperaments, traitThresholds,
      searchQuery: debouncedSearch,
    }),
    [selectedGroups, sizeBands, coatLengths, hypoallergenic, temperaments, traitThresholds, debouncedSearch]
  );

  const { items, filteredCount } = useMemo(
    () => buildGroupedBreedList(breeds, groups, effectiveFilters),
    [breeds, groups, effectiveFilters]
  );

  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);

  return {
    items,
    filteredCount,
    totalCount: breeds.length,
    activeFilterCount,
    groups,
    popularTemperaments,
  };
};
