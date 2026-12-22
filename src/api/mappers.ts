import {
  BreedDetail,
  BreedGroup,
  BreedImage,
  BreedSource,
  BreedSummary,
  ImageAttribution,
  NumericRange,
  PaginationMeta,
} from './types';
import { computeAverageWeightKg, deriveSizeBand, formatRange } from '../utils/formatters';

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const asNullableBoolean = (value: unknown): boolean | null =>
  typeof value === 'boolean' ? value : null;

const asStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    const s = asString(item);
    if (s !== null) result.push(s);
  }
  return result;
};

const parseNumericRange = (value: unknown): NumericRange => {
  if (!isRecord(value)) return { min: null, max: null };
  return {
    min: asNumber(value.min),
    max: asNumber(value.max),
  };
};

const parseAttribution = (value: unknown): ImageAttribution => {
  if (!isRecord(value)) {
    return {
      author: null,
      license: null,
      licenseUrl: null,
      source: null,
      sourceUrl: null,
    };
  }
  return {
    author: asString(value.author),
    license: asString(value.license),
    licenseUrl: asString(value.license_url),
    source: asString(value.source),
    sourceUrl: asString(value.source_url),
  };
};

const parseImages = (value: unknown): BreedImage[] => {
  if (!Array.isArray(value)) return [];
  const images: BreedImage[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!isRecord(raw)) continue;
    const id = asString(raw.id) ?? `img-${i}`;
    const url = asString(raw.url);
    const thumb = asString(raw.thumb);
    const medium = asString(raw.medium);
    const large = asString(raw.large);
    if (!url && !thumb && !medium && !large) continue;
    images.push({
      id,
      url,
      thumb,
      medium,
      large,
      attribution: parseAttribution(raw.attribution),
    });
  }
  return images;
};

const parseSources = (value: unknown): BreedSource[] => {
  if (!Array.isArray(value)) return [];
  const sources: BreedSource[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const url = asString(item.url);
    if (!url) continue;
    sources.push({
      title: asString(item.title) ?? url,
      url,
    });
  }
  return sources;
};

// Empty arrays are explicit removals. Missing fields must never clear cached data.
export const isCompleteBreedPayload = (raw: unknown, breed: BreedDetail): boolean => {
  if (!isRecord(raw) || !isRecord(raw.attributes)) return false;
  const a = raw.attributes;
  return breed.groupId !== 'unknown-group' &&
    (typeof a.description === 'string' || a.description === null) &&
    (typeof a.hypoallergenic === 'boolean' || a.hypoallergenic === null) &&
    [a.life, a.male_weight, a.female_weight, a.male_height, a.female_height,
      a.origin, a.coat, a.traits].every(isRecord) &&
    Array.isArray(a.other_names) && a.other_names.length === breed.otherNames.length &&
    Array.isArray(a.recognized_by) && a.recognized_by.length === breed.recognizedBy.length &&
    Array.isArray(a.sources) && a.sources.length === breed.sources.length &&
    Array.isArray(a.images) && a.images.length === breed.images.length &&
    new Set(breed.images.map((image) => image.id)).size === breed.images.length;
};

export const mapBreedFromApi = (
  raw: unknown,
  groupsById: ReadonlyMap<string, BreedGroup>,
  nowMs: number = Date.now()
): BreedDetail | null => {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const attrs = isRecord(raw.attributes) ? raw.attributes : null;
  if (!id || !attrs) return null;

  const name = asString(attrs.name);
  if (!name) return null;

  const relationships = isRecord(raw.relationships) ? raw.relationships : null;
  const groupRel = relationships && isRecord(relationships.group) ? relationships.group : null;
  const groupData = groupRel && isRecord(groupRel.data) ? groupRel.data : null;
  const groupId = (groupData && asString(groupData.id)) ?? 'unknown-group';
  const groupName = groupsById.get(groupId)?.name ?? 'Other Breeds';

  const life = parseNumericRange(attrs.life);
  const maleWeight = parseNumericRange(attrs.male_weight);
  const femaleWeight = parseNumericRange(attrs.female_weight);
  const maleHeight = parseNumericRange(attrs.male_height);
  const femaleHeight = parseNumericRange(attrs.female_height);

  const avgWeightKg = computeAverageWeightKg(
    maleWeight.min,
    maleWeight.max,
    femaleWeight.min,
    femaleWeight.max
  );
  const sizeBand = deriveSizeBand(avgWeightKg);

  const rawOrigin = isRecord(attrs.origin) ? attrs.origin : null;
  const origin = {
    era: rawOrigin ? asString(rawOrigin.era) : null,
    region: rawOrigin ? asString(rawOrigin.region) : null,
    country: rawOrigin ? asString(rawOrigin.country) : null,
  };

  const rawCoat = isRecord(attrs.coat) ? attrs.coat : null;
  const coatType = rawCoat ? asString(rawCoat.type)?.toLowerCase() ?? null : null;
  const coatLength = rawCoat ? asString(rawCoat.length)?.toLowerCase() ?? null : null;
  const coat = {
    type: coatType,
    length: coatLength,
    colors: rawCoat ? asStringArray(rawCoat.colors) : [],
  };

  const rawTraits = isRecord(attrs.traits) ? attrs.traits : null;
  const traits = {
    energy: rawTraits ? asNumber(rawTraits.energy) : null,
    barking: rawTraits ? asNumber(rawTraits.barking) : null,
    drooling: rawTraits ? asNumber(rawTraits.drooling) : null,
    grooming: rawTraits ? asNumber(rawTraits.grooming) : null,
    shedding: rawTraits ? asNumber(rawTraits.shedding) : null,
    trainability: rawTraits ? asNumber(rawTraits.trainability) : null,
    goodWithDogs: rawTraits ? asNumber(rawTraits.good_with_dogs) : null,
    exerciseMinutes: rawTraits ? asNumber(rawTraits.exercise_minutes) : null,
    apartmentFriendly: rawTraits ? asNumber(rawTraits.apartment_friendly) : null,
    goodWithChildren: rawTraits ? asNumber(rawTraits.good_with_children) : null,
    goodWithStrangers: rawTraits ? asNumber(rawTraits.good_with_strangers) : null,
    temperament: rawTraits ? asStringArray(rawTraits.temperament) : [],
  };

  const otherNames = asStringArray(attrs.other_names);
  const recognizedBy = asStringArray(attrs.recognized_by);
  const sources = parseSources(attrs.sources);
  const images = parseImages(attrs.images);
  const firstImage = images[0] ?? null;

  const weightMin =
    maleWeight.min !== null && femaleWeight.min !== null
      ? Math.min(maleWeight.min, femaleWeight.min)
      : maleWeight.min ?? femaleWeight.min;
  const weightMax =
    maleWeight.max !== null && femaleWeight.max !== null
      ? Math.max(maleWeight.max, femaleWeight.max)
      : maleWeight.max ?? femaleWeight.max;

  const searchText = [name, ...otherNames].join(' ').toLowerCase();

  return {
    id,
    name,
    groupId,
    groupName,
    sizeBand,
    avgWeightKg,
    coatLength,
    coatType,
    hypoallergenic: asNullableBoolean(attrs.hypoallergenic),
    thumbUrl: firstImage?.thumb ?? firstImage?.medium ?? firstImage?.url ?? null,
    mediumUrl: firstImage?.medium ?? firstImage?.large ?? firstImage?.url ?? null,
    lifeSpanLabel: formatRange(life.min, life.max, 'yrs', 'N/A'),
    weightLabel: formatRange(weightMin, weightMax, 'kg', 'N/A'),
    temperamentPreview: traits.temperament.slice(0, 3),
    temperamentTags: traits.temperament.map((t) => t.toLowerCase()),
    goodWithChildren: traits.goodWithChildren,
    goodWithDogs: traits.goodWithDogs,
    goodWithStrangers: traits.goodWithStrangers,
    energy: traits.energy,
    apartmentFriendly: traits.apartmentFriendly,
    trainability: traits.trainability,
    searchText,
    description: asString(attrs.description),
    life,
    maleWeight,
    femaleWeight,
    maleHeight,
    femaleHeight,
    origin,
    coat,
    traits,
    otherNames,
    recognizedBy,
    sources,
    images,
    updatedAt: nowMs,
  };
};

export const mapGroupFromApi = (raw: unknown): BreedGroup | null => {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const attrs = isRecord(raw.attributes) ? raw.attributes : null;
  const name = attrs ? asString(attrs.name) : null;
  if (!id || !name) return null;

  const breedIds: string[] = [];
  const relationships = isRecord(raw.relationships) ? raw.relationships : null;
  const breedsRel = relationships && isRecord(relationships.breeds) ? relationships.breeds : null;
  const breedsData = breedsRel && Array.isArray(breedsRel.data) ? breedsRel.data : [];
  for (const item of breedsData) {
    if (isRecord(item)) {
      const breedId = asString(item.id);
      if (breedId) breedIds.push(breedId);
    }
  }

  return { id, name, breedIds };
};

export const parsePaginationMeta = (raw: unknown, fallbackPage: number): PaginationMeta => {
  if (!isRecord(raw) || !isRecord(raw.meta) || !isRecord(raw.meta.pagination)) {
    return { current: fallbackPage, next: null, last: fallbackPage, records: 0 };
  }
  const p = raw.meta.pagination;
  return {
    current: asNumber(p.current) ?? 0,
    next: asNumber(p.next),
    last: asNumber(p.last) ?? fallbackPage,
    records: asNumber(p.records) ?? 0,
  };
};

export const extractDataArray = (raw: unknown): unknown[] => {
  if (!isRecord(raw) || !Array.isArray(raw.data)) return [];
  return raw.data;
};

export const extractDataObject = (raw: unknown): unknown => {
  if (!isRecord(raw)) return null;
  return raw.data ?? null;
};

export const toBreedSummary = (detail: BreedDetail): BreedSummary => ({
  id: detail.id,
  name: detail.name,
  groupId: detail.groupId,
  groupName: detail.groupName,
  sizeBand: detail.sizeBand,
  avgWeightKg: detail.avgWeightKg,
  coatLength: detail.coatLength,
  coatType: detail.coatType,
  hypoallergenic: detail.hypoallergenic,
  thumbUrl: detail.thumbUrl,
  mediumUrl: detail.mediumUrl,
  lifeSpanLabel: detail.lifeSpanLabel,
  weightLabel: detail.weightLabel,
  temperamentPreview: detail.temperamentPreview,
  temperamentTags: detail.temperamentTags,
  goodWithChildren: detail.goodWithChildren,
  goodWithDogs: detail.goodWithDogs,
  goodWithStrangers: detail.goodWithStrangers,
  energy: detail.energy,
  apartmentFriendly: detail.apartmentFriendly,
  trainability: detail.trainability,
  searchText: detail.searchText,
});
