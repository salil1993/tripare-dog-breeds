export type SizeBand = 'small' | 'medium' | 'large' | 'giant' | 'unknown';

export type CoatLengthFilter = 'short' | 'medium' | 'long' | 'wire';

export type NumericTraitKey =
  | 'energy'
  | 'barking'
  | 'drooling'
  | 'grooming'
  | 'shedding'
  | 'trainability'
  | 'good_with_dogs'
  | 'exercise_minutes'
  | 'apartment_friendly'
  | 'good_with_children'
  | 'good_with_strangers';

export interface NumericRange {
  min: number | null;
  max: number | null;
}

export interface BreedOrigin {
  era: string | null;
  region: string | null;
  country: string | null;
}

export interface BreedCoat {
  type: string | null;
  length: string | null;
  colors: string[];
}

export interface BreedTraits {
  energy: number | null;
  barking: number | null;
  drooling: number | null;
  grooming: number | null;
  shedding: number | null;
  trainability: number | null;
  goodWithDogs: number | null;
  exerciseMinutes: number | null;
  apartmentFriendly: number | null;
  goodWithChildren: number | null;
  goodWithStrangers: number | null;
  temperament: string[];
}

export interface ImageAttribution {
  author: string | null;
  license: string | null;
  licenseUrl: string | null;
  source: string | null;
  sourceUrl: string | null;
}

export type ImageVariant = 'thumb' | 'medium' | 'large' | 'url';

export interface BreedImage {
  id: string;
  url: string | null;
  thumb: string | null;
  medium: string | null;
  large: string | null;
  attribution: ImageAttribution;
}

export interface BreedSource {
  title: string;
  url: string;
}

export interface BreedGroup {
  id: string;
  name: string;
  breedIds: string[];
}

/**
 * Lightweight projection used in the 283-row virtualized list so cells avoid
 * subscribing to heavy nested arrays (9 images, sources, long descriptions).
 */
export interface BreedSummary {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
  sizeBand: SizeBand;
  avgWeightKg: number | null;
  coatLength: string | null;
  coatType: string | null;
  hypoallergenic: boolean | null;
  thumbUrl: string | null;
  mediumUrl: string | null;
  lifeSpanLabel: string;
  weightLabel: string;
  temperamentPreview: string[];
  temperamentTags: string[];
  goodWithChildren: number | null;
  goodWithDogs: number | null;
  goodWithStrangers: number | null;
  energy: number | null;
  apartmentFriendly: number | null;
  trainability: number | null;
  searchText: string;
}

/**
 * Full normalized breed entity stored in SQLite and loaded for Breed Details.
 */
export interface BreedDetail extends BreedSummary {
  description: string | null;
  life: NumericRange;
  maleWeight: NumericRange;
  femaleWeight: NumericRange;
  maleHeight: NumericRange;
  femaleHeight: NumericRange;
  origin: BreedOrigin;
  coat: BreedCoat;
  traits: BreedTraits;
  otherNames: string[];
  recognizedBy: string[];
  sources: BreedSource[];
  images: BreedImage[];
  updatedAt: number;
}

export type SyncStatus = 'idle' | 'syncing' | 'success' | 'partial' | 'error';

export interface SyncMetadata {
  lastSyncedAt: number | null;
  status: SyncStatus;
  totalExpected: number;
  totalSynced: number;
  pagesFetched: number;
  totalPages: number;
  lastError: string | null;
}

export interface ThumbWarmingStatus {
  cached: number;
  total: number;
  active: boolean;
}

export interface TraitThresholdFilter {
  trait: 'good_with_children' | 'good_with_dogs' | 'good_with_strangers' | 'energy' | 'apartment_friendly' | 'trainability';
  minScore: number;
}

export interface BreedFilters {
  searchQuery: string;
  groupIds: string[];
  sizeBands: Exclude<SizeBand, 'unknown'>[];
  coatLengths: CoatLengthFilter[];
  hypoallergenic: 'any' | 'yes' | 'no';
  temperaments: string[];
  traitThresholds: TraitThresholdFilter[];
}

export interface PaginationMeta {
  current: number;
  next: number | null;
  last: number;
  records: number;
}
