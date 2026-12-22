import { BreedGroup, BreedSummary } from '../api/types';
import {
  buildGroupedBreedList,
  countActiveFilters,
  DEFAULT_FILTERS,
  extractPopularTemperaments,
} from '../utils/filtering';
import { computeAverageWeightKg, deriveSizeBand } from '../utils/formatters';

const makeBreed = (overrides: Partial<BreedSummary>): BreedSummary => ({
  id: 'b-default',
  name: 'Sample Breed',
  groupId: 'g-1',
  groupName: 'Herding Group',
  sizeBand: 'medium',
  avgWeightKg: 18,
  coatLength: 'medium',
  coatType: 'double',
  hypoallergenic: false,
  thumbUrl: null,
  mediumUrl: null,
  lifeSpanLabel: '12–14 yrs',
  weightLabel: '15–20 kg',
  temperamentPreview: ['loyal'],
  temperamentTags: ['loyal'],
  goodWithChildren: 4,
  goodWithDogs: 3,
  goodWithStrangers: 3,
  energy: 4,
  apartmentFriendly: 3,
  trainability: 5,
  searchText: 'sample breed',
  ...overrides,
});

describe('Size band derivation and multi-select breed filtering', () => {
  const groups: BreedGroup[] = [
    { id: 'g-herding', name: 'Herding Group', breedIds: [] },
    { id: 'g-toy', name: 'Toy Group', breedIds: [] },
    { id: 'g-working', name: 'Working Group', breedIds: [] },
  ];

  const breeds: BreedSummary[] = [
    makeBreed({
      id: 'b1',
      name: 'Affenpinscher',
      groupId: 'g-toy',
      groupName: 'Toy Group',
      sizeBand: 'small',
      coatLength: 'short',
      coatType: 'wire',
      hypoallergenic: true,
      goodWithChildren: 3,
      temperamentPreview: ['confident', 'curious'],
      temperamentTags: ['confident', 'curious'],
      searchText: 'affenpinscher monkey terrier',
    }),
    makeBreed({
      id: 'b2',
      name: 'Border Collie',
      groupId: 'g-herding',
      groupName: 'Herding Group',
      sizeBand: 'medium',
      coatLength: 'medium',
      coatType: 'double',
      hypoallergenic: false,
      goodWithChildren: 4,
      temperamentPreview: ['intelligent', 'loyal'],
      temperamentTags: ['intelligent', 'loyal'],
      searchText: 'border collie',
    }),
    makeBreed({
      id: 'b3',
      name: 'Saint Bernard',
      groupId: 'g-working',
      groupName: 'Working Group',
      sizeBand: 'giant',
      coatLength: 'long',
      coatType: 'long',
      hypoallergenic: null,
      goodWithChildren: 5,
      temperamentPreview: ['gentle', 'loyal'],
      temperamentTags: ['gentle', 'loyal'],
      searchText: 'saint bernard alpine mastiff',
    }),
  ];

  it('derives size bands accurately across weight buckets', () => {
    expect(deriveSizeBand(computeAverageWeightKg(4, 6, 4, 6))).toBe('small');
    expect(deriveSizeBand(computeAverageWeightKg(14, 19, 12, 17))).toBe('medium');
    expect(deriveSizeBand(computeAverageWeightKg(28, 36, 25, 32))).toBe('large');
    expect(deriveSizeBand(computeAverageWeightKg(55, 80, 50, 70))).toBe('giant');
    expect(deriveSizeBand(null)).toBe('unknown');
  });

  it('searches by primary name and other_names', () => {
    const res = buildGroupedBreedList(breeds, groups, {
      ...DEFAULT_FILTERS,
      searchQuery: 'monkey terrier',
    });
    expect(res.filteredCount).toBe(1);
    expect(res.items.find((i) => i.type === 'breed')?.id).toBe('b1');
  });

  it('treats coat.type === "wire" as matching wire coat filter', () => {
    const res = buildGroupedBreedList(breeds, groups, {
      ...DEFAULT_FILTERS,
      coatLengths: ['wire'],
    });
    expect(res.filteredCount).toBe(1);
    expect(res.items.find((i) => i.type === 'breed')?.id).toBe('b1');
  });

  it('combines group, hypoallergenic, and trait threshold filters', () => {
    const filters = {
      ...DEFAULT_FILTERS,
      groupIds: ['g-herding', 'g-working'],
      traitThresholds: [{ trait: 'good_with_children' as const, minScore: 5 }],
    };
    const res = buildGroupedBreedList(breeds, groups, filters);
    expect(res.filteredCount).toBe(1);
    expect(res.items.map((i) => i.id)).toEqual(['header-g-working', 'b3']);
    expect(countActiveFilters(filters)).toBe(2);
  });

  it('preserves unknown hypoallergenic under Any and excludes from Yes/No', () => {
    const anyRes = buildGroupedBreedList(breeds, groups, {
      ...DEFAULT_FILTERS,
      hypoallergenic: 'any',
    });
    expect(anyRes.filteredCount).toBe(3);

    const yesRes = buildGroupedBreedList(breeds, groups, {
      ...DEFAULT_FILTERS,
      hypoallergenic: 'yes',
    });
    expect(yesRes.items.filter((i) => i.type === 'breed').map((i) => i.id)).toEqual(['b1']);

    const noRes = buildGroupedBreedList(breeds, groups, {
      ...DEFAULT_FILTERS,
      hypoallergenic: 'no',
    });
    expect(noRes.items.filter((i) => i.type === 'breed').map((i) => i.id)).toEqual(['b2']);
  });

  it('filters by multi-select temperament tags and extracts popular tags', () => {
    const res = buildGroupedBreedList(breeds, groups, {
      ...DEFAULT_FILTERS,
      temperaments: ['gentle'],
    });
    expect(res.items.filter((i) => i.type === 'breed').map((i) => i.id)).toEqual(['b3']);
    expect(extractPopularTemperaments(breeds)[0]).toBe('loyal');
  });
});
