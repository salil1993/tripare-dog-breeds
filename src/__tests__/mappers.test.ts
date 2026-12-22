import { mapBreedFromApi, mapGroupFromApi, parsePaginationMeta } from '../api/mappers';
import { BreedGroup } from '../api/types';

describe('API mappers & messy source data handling', () => {
  const groups = new Map<string, BreedGroup>([
    ['g-hound', { id: 'g-hound', name: 'Hound Group', breedIds: [] }],
    ['g-toy', { id: 'g-toy', name: 'Toy Group', breedIds: [] }],
  ]);

  it('normalizes a complete breed record including wire coat type and attributions', () => {
    const raw = {
      id: 'b-1',
      type: 'breed',
      attributes: {
        name: 'Affenpinscher',
        description: 'Playful companion.',
        life: { min: 14, max: 16 },
        male_weight: { min: 4, max: 6 },
        female_weight: { min: 4, max: 6 },
        male_height: { min: 23, max: 29 },
        female_height: { min: 23, max: 29 },
        hypoallergenic: true,
        origin: { era: '17th century', region: 'Central Europe', country: 'Germany' },
        coat: { type: 'wire', length: 'short', colors: ['black', 'gray'] },
        traits: {
          energy: 3,
          barking: 3,
          drooling: 1,
          grooming: 3,
          shedding: 2,
          trainability: 3,
          good_with_dogs: 3,
          exercise_minutes: 30,
          apartment_friendly: 5,
          good_with_children: 3,
          good_with_strangers: 2,
          temperament: ['confident', 'curious'],
        },
        other_names: ['Monkey Terrier', 'Affen'],
        recognized_by: ['AKC', 'FCI'],
        images: [
          {
            id: 'img-1',
            url: 'https://images.dogapi.dog/orig',
            thumb: 'https://images.dogapi.dog/thumb',
            medium: 'https://images.dogapi.dog/med',
            large: 'https://images.dogapi.dog/large',
            attribution: {
              author: null,
              license: 'CC0',
              license_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
              source: 'wikimedia_commons',
              source_url: 'https://commons.wikimedia.org/wiki/File:Test.jpg',
            },
          },
        ],
      },
      relationships: {
        group: { data: { id: 'g-toy', type: 'group' } },
      },
    };

    const mapped = mapBreedFromApi(raw, groups, 1000);
    expect(mapped).not.toBeNull();
    expect(mapped?.name).toBe('Affenpinscher');
    expect(mapped?.groupName).toBe('Toy Group');
    expect(mapped?.sizeBand).toBe('small');
    expect(mapped?.coatType).toBe('wire');
    expect(mapped?.coatLength).toBe('short');
    expect(mapped?.hypoallergenic).toBe(true);
    expect(mapped?.searchText).toContain('monkey terrier');
    expect(mapped?.images[0]?.attribution.author).toBeNull();
    expect(mapped?.images[0]?.attribution.license).toBe('CC0');
  });

  it('handles messy partial records with empty coat, height, origin, and traits', () => {
    const raw = {
      id: 'b-messy',
      type: 'breed',
      attributes: {
        name: 'Bavarian Mountain Scent Hound',
        male_weight: { min: 20, max: 30 },
        female_weight: { min: 17, max: 25 },
        male_height: {},
        female_height: {},
        origin: {},
        coat: {},
        traits: {},
        images: [],
      },
      relationships: {
        group: { data: { id: 'g-hound', type: 'group' } },
      },
    };

    const mapped = mapBreedFromApi(raw, groups, 2000);
    expect(mapped).not.toBeNull();
    expect(mapped?.sizeBand).toBe('medium');
    expect(mapped?.coatLength).toBeNull();
    expect(mapped?.hypoallergenic).toBeNull();
    expect(mapped?.traits.energy).toBeNull();
    expect(mapped?.traits.exerciseMinutes).toBeNull();
    expect(mapped?.traits.temperament).toEqual([]);
    expect(mapped?.origin.country).toBeNull();
    expect(mapped?.thumbUrl).toBeNull();
  });

  it('rejects malformed non-object or missing-name payloads safely', () => {
    expect(mapBreedFromApi(null, groups)).toBeNull();
    expect(mapBreedFromApi('bad', groups)).toBeNull();
    expect(mapBreedFromApi({ id: '1', attributes: {} }, groups)).toBeNull();
    expect(mapGroupFromApi({ id: 'g1', attributes: { name: '' } })).toBeNull();
  });

  it('parses pagination metadata with safe defaults', () => {
    expect(
      parsePaginationMeta({ meta: { pagination: { current: 2, next: 3, last: 6, records: 283 } } }, 1)
    ).toEqual({ current: 2, next: 3, last: 6, records: 283 });
    expect(parsePaginationMeta({}, 4)).toEqual({ current: 4, next: null, last: 4, records: 0 });
  });
});
