import { fetchJsonWithRetry } from '../api/client';
import { fetchAllBreedsPaginated } from '../api/dogApi';
import { endpoints } from '../api/endpoints';
import { ENV } from '../config/env';

const makeBreedDto = (id: string, name: string) => ({
  id,
  type: 'breed',
  attributes: { name, description: 'Dog', life: {}, male_height: {}, female_height: {},
    hypoallergenic: false, origin: {}, coat: {}, traits: {}, other_names: [],
    recognized_by: [], sources: [], images: [], male_weight: { min: 10, max: 15 }, female_weight: { min: 10, max: 14 } },
  relationships: { group: { data: { id: 'g1', type: 'group' } } },
});

describe('API retry client and paginated dataset assembly', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it.each([
    [endpoints.groups, '/groups'],
    [endpoints.breedById('a/b ?'), '/breeds/a%2Fb%20%3F'],
    [endpoints.breedsPage(2, 48), '/breeds?page%5Bnumber%5D=2&page%5Bsize%5D=48'],
  ] as const)('applies the configured base URL once for %s', async (endpoint, path) => {
    const mockFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    globalThis.fetch = mockFetch;
    await fetchJsonWithRetry(endpoint);
    expect(mockFetch).toHaveBeenCalledWith(ENV.dogApiBaseUrl + path, expect.any(Object));
  });

  it('retries retryable 503 responses with exponential backoff and succeeds', async () => {
    const sleepCalls: number[] = [];
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable' })
      .mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: { ok: true } }),
      });
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const result = await fetchJsonWithRetry(endpoints.groups, {
      maxRetries: 3,
      baseDelayMs: 100,
      sleep: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    expect(result).toEqual({ data: { ok: true } });
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(sleepCalls).toHaveLength(2);
    expect(sleepCalls[1]).toBeGreaterThan(sleepCalls[0]!);
  });

  it('does not retry non-retryable 404 responses', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    });
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    await expect(
      fetchJsonWithRetry(endpoints.breedById('missing'), {
        maxRetries: 3,
        sleep: async () => undefined,
      })
    ).rejects.toThrow('HTTP 404');

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('merges pages and surfaces partialError if one page fails', async () => {
    const mockFetch = jest.fn(async (input: RequestInfo | URL) => {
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
            meta: { pagination: { current: 1, next: 2, last: 3, records: 3 } },
          }),
        };
      }
      if (url.includes('page%5Bnumber%5D=2')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [makeBreedDto('b2', 'Golden Retriever')],
            meta: { pagination: { current: 2, next: 3, last: 3, records: 3 } },
          }),
        };
      }
      return { ok: false, status: 400, statusText: 'Bad Request' };
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const names: string[] = [];
    const result = await fetchAllBreedsPaginated({
      onPage: ({ breedsInPage }) => { names.push(...breedsInPage.map((b) => b.name)); },
    });
    expect(result).not.toHaveProperty('breeds');
    expect(names).toEqual(['Labrador', 'Golden Retriever']);
    expect(result.isComplete).toBe(false);
    expect(result.pagesFetched).toBe(2);
    expect(result.totalPages).toBe(3);
    expect(result.partialError).toContain('HTTP 400');
  });

  it('flags incomplete sync when duplicate IDs replace a valid record across pages', async () => {
    const mockFetch = jest.fn(async (input: RequestInfo | URL) => {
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
      // Page 2 repeats b1 instead of b2
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [makeBreedDto('b1', 'Labrador')],
          meta: { pagination: { current: 2, next: null, last: 2, records: 2 } },
        }),
      };
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const result = await fetchAllBreedsPaginated();
    expect(result.uniqueBreedIds.size).toBe(1);
    expect(result.isComplete).toBe(false);
    expect(result.partialError).toContain('1 of 2 unique breeds');
  });

  it('flags dropped unmappable records and empty pages as incomplete', async () => {
    const mockFetch = jest.fn(async (input: RequestInfo | URL) => {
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
            data: [makeBreedDto('b1', 'Labrador'), { id: 'bad', attributes: {} }],
            meta: { pagination: { current: 1, next: 2, last: 2, records: 3 } },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [],
          meta: { pagination: { current: 2, next: null, last: 2, records: 3 } },
        }),
      };
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const result = await fetchAllBreedsPaginated();
    expect(result.droppedCount).toBe(1);
    expect(result.isComplete).toBe(false);
    expect(result.partialError).toContain('invalid record');
    expect(result.partialError).toContain('empty dataset');
  });

  it('marks cancellation between batches as incomplete rather than success', async () => {
    const controller = new AbortController();
    const mockFetch = jest.fn(async (input: RequestInfo | URL) => {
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
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [makeBreedDto('b1', 'Labrador')],
          meta: { pagination: { current: 1, next: 2, last: 3, records: 3 } },
        }),
      };
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const result = await fetchAllBreedsPaginated({
      signal: controller.signal,
      onPage: () => {
        controller.abort();
      },
    });

    expect(result.cancelled).toBe(true);
    expect(result.isComplete).toBe(false);
    expect(result.partialError).toContain('cancelled');
  });

  it('falls back to cached groups when /groups fails without blocking breed pages', async () => {
    const mockFetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/groups')) {
        return { ok: false, status: 404, statusText: 'Not Found' };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [makeBreedDto('b1', 'Labrador')],
          meta: { pagination: { current: 1, next: null, last: 1, records: 1 } },
        }),
      };
    });

    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const result = await fetchAllBreedsPaginated({
      onPage: ({ breedsInPage }) => {
        expect(breedsInPage[0]?.groupName).toBe('Sporting Group');
      },
      initialGroups: [{ id: 'g1', name: 'Sporting Group', breedIds: ['b1'] }],
    });

    expect(result.isComplete).toBe(true);
    expect(result.groupWarning).toContain('Using cached group labels');
  });
});
