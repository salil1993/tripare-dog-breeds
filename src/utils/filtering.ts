import { BreedFilters, BreedGroup, BreedSummary, TraitThresholdFilter } from '../api/types';

export type BreedListItem =
  | { type: 'header'; id: string; groupId: string; groupName: string; count: number }
  | { type: 'breed'; id: string; breed: BreedSummary };

// SORT-1a: uncomment (type used by the hook + screen)
// export type SortOrder = 'asc' | 'desc';

export const DEFAULT_FILTERS: BreedFilters = {
  searchQuery: '',
  groupIds: [],
  sizeBands: [],
  coatLengths: [],
  hypoallergenic: 'any',
  temperaments: [],
  traitThresholds: [],
};

const getTraitScore = (
  breed: BreedSummary,
  trait: TraitThresholdFilter['trait']
): number | null => {
  switch (trait) {
    case 'good_with_children':
      return breed.goodWithChildren;
    case 'good_with_dogs':
      return breed.goodWithDogs;
    case 'good_with_strangers':
      return breed.goodWithStrangers;
    case 'energy':
      return breed.energy;
    case 'apartment_friendly':
      return breed.apartmentFriendly;
    case 'trainability':
      return breed.trainability;
  }
};

export const matchesFilters = (
  breed: BreedSummary,
  filters: BreedFilters,
  normalizedQuery: string
): boolean => {
  if (normalizedQuery.length > 0 && !breed.searchText.includes(normalizedQuery)) {
    return false;
  }

  if (filters.groupIds.length > 0 && !filters.groupIds.includes(breed.groupId)) {
    return false;
  }

  if (filters.sizeBands.length > 0) {
    if (breed.sizeBand === 'unknown' || !filters.sizeBands.includes(breed.sizeBand)) {
      return false;
    }
  }

  if (filters.coatLengths.length > 0) {
    // Note: Dog API v2 places "wire" in coat.type while length holds short/medium/long/hairless.
    const matchesCoat = filters.coatLengths.some((selected) => {
      if (selected === 'wire') {
        return breed.coatType === 'wire' || breed.coatLength === 'wire';
      }
      return breed.coatLength === selected;
    });
    if (!matchesCoat) return false;
  }

  if (filters.hypoallergenic === 'yes' && breed.hypoallergenic !== true) {
    return false;
  }
  if (filters.hypoallergenic === 'no' && breed.hypoallergenic !== false) {
    return false;
  }

  if (filters.temperaments.length > 0) {
    const matchesTemperament = filters.temperaments.some((tag) =>
      breed.temperamentTags.includes(tag)
    );
    if (!matchesTemperament) return false;
  }

  for (const threshold of filters.traitThresholds) {
    const score = getTraitScore(breed, threshold.trait);
    if (score === null || score < threshold.minScore) {
      return false;
    }
  }

  return true;
};

export const countActiveFilters = (filters: BreedFilters): number => {
  let count = 0;
  if (filters.groupIds.length > 0) count += 1;
  if (filters.sizeBands.length > 0) count += 1;
  if (filters.coatLengths.length > 0) count += 1;
  if (filters.hypoallergenic !== 'any') count += 1;
  if (filters.temperaments.length > 0) count += 1;
  count += filters.traitThresholds.length;
  return count;
};

export const extractPopularTemperaments = (
  breeds: readonly BreedSummary[],
  limit: number = 18
): string[] => {
  const counts = new Map<string, number>();
  for (const breed of breeds) {
    for (const tag of breed.temperamentTags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .slice(0, limit)
    .map(([tag]) => tag);
};

export const buildGroupedBreedList = (
  breeds: readonly BreedSummary[],
  groups: readonly BreedGroup[],
  filters: BreedFilters
  // SORT-1b: add this parameter  ->  , sortOrder: SortOrder = 'asc'
): { items: BreedListItem[]; filteredCount: number } => {
  // SORT-1c: uncomment  (1 = A-Z, -1 = Z-A)
  // const dir = sortOrder === 'asc' ? 1 : -1;
  const normalizedQuery = filters.searchQuery.trim().toLowerCase();
  const buckets = new Map<string, BreedSummary[]>();
  let filteredCount = 0;

  for (const breed of breeds) {
    if (!matchesFilters(breed, filters, normalizedQuery)) continue;
    filteredCount += 1;
    const list = buckets.get(breed.groupId);
    if (list) {
      list.push(breed);
    } else {
      buckets.set(breed.groupId, [breed]);
    }
  }

  const orderedGroups = [...groups].sort((a, b) => a.name.localeCompare(b.name));
  // SORT-1d: swap the line above for this one (sorts group headers too)
  // const orderedGroups = [...groups].sort((a, b) => a.name.localeCompare(b.name) * dir);
  const seenGroupIds = new Set<string>();
  const items: BreedListItem[] = [];

  for (const group of orderedGroups) {
    const groupBreeds = buckets.get(group.id);
    if (!groupBreeds || groupBreeds.length === 0) continue;
    seenGroupIds.add(group.id);
    groupBreeds.sort((a, b) => a.name.localeCompare(b.name));
    // SORT-1e: swap the line above for this one
    // groupBreeds.sort((a, b) => a.name.localeCompare(b.name) * dir);
    items.push({
      type: 'header',
      id: `header-${group.id}`,
      groupId: group.id,
      groupName: group.name,
      count: groupBreeds.length,
    });
    for (const breed of groupBreeds) {
      items.push({ type: 'breed', id: breed.id, breed });
    }
  }

  // Fallback for any breeds whose groupId wasn't in the groups list
  for (const [groupId, groupBreeds] of buckets.entries()) {
    if (seenGroupIds.has(groupId) || groupBreeds.length === 0) continue;
    groupBreeds.sort((a, b) => a.name.localeCompare(b.name));
    // SORT-1e: swap the line above for this one
    // groupBreeds.sort((a, b) => a.name.localeCompare(b.name) * dir);
    const fallbackName = groupBreeds[0]?.groupName ?? 'Other Breeds';
    items.push({
      type: 'header',
      id: `header-${groupId}`,
      groupId,
      groupName: fallbackName,
      count: groupBreeds.length,
    });
    for (const breed of groupBreeds) {
      items.push({ type: 'breed', id: breed.id, breed });
    }
  }

  return { items, filteredCount };
};
