import { ApiError, fetchJsonWithRetry } from './client';
import { ENV } from '../config/env';
import { endpoints } from './endpoints';
import {
  extractDataArray,
  extractDataObject,
  isCompleteBreedPayload,
  mapBreedFromApi,
  mapGroupFromApi,
  parsePaginationMeta,
} from './mappers';
import { BreedDetail, BreedGroup } from './types';

export interface PaginatedSyncProgress {
  page: number;
  totalPages: number;
  totalRecords: number;
  breedsInPage: BreedDetail[];
  incompleteBreeds: BreedDetail[];
}

export interface FetchAllBreedsOptions {
  initialGroups?: readonly BreedGroup[];
  onPage?: (progress: PaginatedSyncProgress) => Promise<void> | void;
  signal?: AbortSignal;
}

export interface FetchAllBreedsResult {
  groups: BreedGroup[];
  groupWarning: string | null;
  uniqueBreedIds: Set<string>;
  totalRecords: number;
  totalPages: number;
  pagesFetched: number;
  droppedCount: number;
  cancelled: boolean;
  isComplete: boolean;
  partialError: string | null;
}

export const fetchGroups = async (signal?: AbortSignal): Promise<BreedGroup[]> => {
  const raw = await fetchJsonWithRetry(endpoints.groups, { signal });
  const items = extractDataArray(raw);
  const groups: BreedGroup[] = [];
  for (const item of items) {
    const parsed = mapGroupFromApi(item);
    if (parsed) groups.push(parsed);
  }
  const advertised = parsePaginationMeta(raw, 1).records;
  if (!groups.length || groups.length !== items.length ||
      new Set(groups.map((group) => group.id)).size !== groups.length ||
      (advertised > 0 && advertised !== groups.length)) {
    throw new ApiError('Incomplete group labels', null, true);
  }
  return groups;
};

export const fetchBreedById = async (
  breedId: string,
  groupsById: ReadonlyMap<string, BreedGroup>,
  signal?: AbortSignal
): Promise<BreedDetail> => {
  const raw = await fetchJsonWithRetry(endpoints.breedById(breedId), { signal });
  const data = extractDataObject(raw);
  const breed = mapBreedFromApi(data, groupsById);
  if (!breed || breed.id !== breedId) {
    throw new ApiError('Unexpected breed identity', null, false);
  }
  if (!isCompleteBreedPayload(data, breed)) {
    throw new ApiError('Incomplete breed details', null, false);
  }
  return breed;
};

export const fetchBreedsPage = async (
  page: number,
  pageSize: number,
  groupsById: ReadonlyMap<string, BreedGroup>,
  signal?: AbortSignal
): Promise<{
  breeds: BreedDetail[];
  incompleteBreeds: BreedDetail[];
  droppedCount: number;
  lastPage: number;
  totalRecords: number;
}> => {
  const raw = await fetchJsonWithRetry(endpoints.breedsPage(page, pageSize), { signal });
  const meta = parsePaginationMeta(raw, page);
  const items = extractDataArray(raw);

  // Dog API omits last and next on the terminal page. The mapper defaults last to page.
  if (meta.current !== page || !Number.isSafeInteger(meta.records) || meta.records < 1 ||
      !Number.isSafeInteger(meta.last) || meta.last < page || meta.last > meta.records ||
      meta.next !== (page < meta.last ? page + 1 : null)) {
    throw new ApiError(`Invalid pagination metadata on page ${page}`, null, false);
  }
  if (items.length === 0) {
    throw new ApiError(`Page ${page} returned an empty dataset`, null, true);
  }

  const breeds: BreedDetail[] = [];
  const incompleteBreeds: BreedDetail[] = [];
  let droppedCount = 0;
  for (const item of items) {
    const mapped = mapBreedFromApi(item, groupsById);
    if (mapped && isCompleteBreedPayload(item, mapped)) {
      breeds.push(mapped);
    } else {
      // A new sparse entry is useful for browsing, but must not replace a richer row.
      if (mapped && new Set(mapped.images.map((image) => image.id)).size === mapped.images.length) {
        incompleteBreeds.push(mapped);
      }
      droppedCount += 1;
    }
  }

  return {
    breeds,
    incompleteBreeds,
    droppedCount,
    lastPage: meta.last,
    totalRecords: meta.records,
  };
};

const appendError = (existing: string | null, next: string): string =>
  existing ? `${existing}; ${next}` : next;

/**
 * Fetches groups once (falling back to cached groups on failure so catalog sync isn't blocked),
 * fetches page 1 to discover pagination metadata, and fetches pages 2..N with concurrency 2.
 * Verifies page coverage, valid record count, and unique breed IDs before marking `isComplete`.
 */
export const fetchAllBreedsPaginated = async (
  optionsOrOnPage?: FetchAllBreedsOptions | ((progress: PaginatedSyncProgress) => Promise<void> | void),
  legacySignal?: AbortSignal
): Promise<FetchAllBreedsResult> => {
  const options: FetchAllBreedsOptions =
    typeof optionsOrOnPage === 'function'
      ? { onPage: optionsOrOnPage, signal: legacySignal }
      : optionsOrOnPage ?? {};

  const { initialGroups = [], onPage, signal } = options;
  const pageSize = ENV.breedsPageSize;

  let groups: BreedGroup[] = [...initialGroups];
  let groupWarning: string | null = null;

  try {
    const freshGroups = await fetchGroups(signal);
    if (freshGroups.length > 0) {
      groups = freshGroups;
    }
  } catch (err: unknown) {
    if (signal?.aborted) {
      throw err;
    }
    const reason = err instanceof Error ? err.message : 'Groups request failed';
    if (groups.length > 0) {
      groupWarning = `Using cached group labels (${reason})`;
    } else {
      groupWarning = `Group labels unavailable (${reason})`;
    }
  }

  const groupsById = new Map(groups.map((g) => [g.id, g]));

  const first = await fetchBreedsPage(1, pageSize, groupsById, signal);
  const totalPages = first.lastPage;
  const totalRecords = first.totalRecords;

  const uniqueBreedIds = new Set(first.breeds.map((breed) => breed.id));

  const pagesSucceeded = new Set<number>([1]);
  let droppedCount = first.droppedCount;
  let cancelled = false;
  let partialError: string | null = null;

  if (first.droppedCount > 0) {
    partialError = appendError(
      partialError,
      `Page 1 had ${first.droppedCount} invalid record(s)`
    );
  }

  if (onPage) {
    await onPage({
      page: 1,
      totalPages,
      totalRecords,
      breedsInPage: first.breeds,
      incompleteBreeds: first.incompleteBreeds,
    });
  }

  let received = first.breeds.length;

  const concurrency = 2;
  for (let i = 2; i <= totalPages; i += concurrency) {
    if (signal?.aborted) {
      cancelled = true;
      partialError = appendError(partialError, 'Sync cancelled before all pages completed');
      break;
    }

    const batch = i < totalPages ? [i, i + 1] : [i];
    const settled = await Promise.allSettled(
      batch.map(async (pageNum) => {
        const res = await fetchBreedsPage(pageNum, pageSize, groupsById, signal);
        if (res.lastPage !== totalPages || res.totalRecords !== totalRecords) {
          throw new ApiError(`Pagination changed on page ${pageNum}`, null, false);
        }
        return { pageNum, ...res };
      })
    );

    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        const { pageNum, breeds, droppedCount: pageDropped } = outcome.value;
        received += breeds.length;
        pagesSucceeded.add(pageNum);
        droppedCount += pageDropped;
        for (const b of breeds) {
          uniqueBreedIds.add(b.id);
        }
        if (pageDropped > 0) {
          partialError = appendError(
            partialError,
            `Page ${pageNum} had ${pageDropped} invalid record(s)`
          );
        }
        if (onPage) {
          await onPage({
            page: pageNum,
            totalPages,
            totalRecords,
            breedsInPage: breeds,
            incompleteBreeds: outcome.value.incompleteBreeds,
          });
        }
      } else {
        if (signal?.aborted) {
          cancelled = true;
        }
        const reason =
          outcome.reason instanceof Error ? outcome.reason.message : 'Page fetch failed';
        partialError = appendError(partialError, reason);
      }
    }
  }

  if (signal?.aborted) cancelled = true;
  if (!cancelled && partialError === null) {
    if (pagesSucceeded.size < totalPages) {
      partialError = `Only ${pagesSucceeded.size} of ${totalPages} pages completed`;
    } else if (received !== totalRecords || uniqueBreedIds.size !== totalRecords) {
      partialError = `Incomplete dataset: ${uniqueBreedIds.size} of ${totalRecords} unique breeds received`;
    }
  }

  const isComplete =
    !cancelled &&
    partialError === null &&
    pagesSucceeded.size === totalPages &&
    droppedCount === 0 &&
    received === totalRecords && uniqueBreedIds.size === totalRecords;

  return {
    groups,
    groupWarning,
    uniqueBreedIds,
    totalRecords,
    totalPages,
    pagesFetched: pagesSucceeded.size,
    droppedCount,
    cancelled,
    isComplete,
    partialError,
  };
};
