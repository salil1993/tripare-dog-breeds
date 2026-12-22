import { ENV } from '../config/env';

const BASE_URL = ENV.dogApiBaseUrl;

export class ApiError extends Error {
  readonly status: number | null;
  readonly isRetryable: boolean;

  constructor(message: string, status: number | null = null, isRetryable: boolean = true) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isRetryable = isRetryable;
  }
}

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableStatus = (status: number): boolean =>
  status === 408 || status === 429 || (status >= 500 && status <= 599);

export const fetchJsonWithRetry = async (
  endpoint: `/${string}`,
  options: RetryOptions = {}
): Promise<unknown> => {
  const url = BASE_URL + endpoint;
  const maxRetries = options.maxRetries ?? ENV.apiMaxRetries;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const maxDelayMs = options.maxDelayMs ?? 8000;
  const timeoutMs = options.timeoutMs ?? ENV.apiTimeoutMs;
  const sleep = options.sleep ?? defaultSleep;

  let lastError: Error = new ApiError('Request failed');

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new ApiError('Request aborted', null, false);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const onParentAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const retryable = isRetryableStatus(response.status);
        throw new ApiError(`HTTP ${response.status}: ${response.statusText || 'Error'}`, response.status, retryable);
      }

      const json: unknown = await response.json();
      return json;
    } catch (err: unknown) {
      if (options.signal?.aborted) {
        throw new ApiError('Request aborted', null, false);
      }

      if (err instanceof ApiError) {
        lastError = err;
        if (!err.isRetryable || attempt === maxRetries) {
          throw err;
        }
      } else if (err instanceof Error && err.name === 'AbortError') {
        lastError = new ApiError(`Request timed out after ${timeoutMs}ms`, null, true);
        if (attempt === maxRetries) throw lastError;
      } else {
        const message = err instanceof Error ? err.message : 'Network error';
        lastError = new ApiError(message, null, true);
        if (attempt === maxRetries) throw lastError;
      }

      // Exponential backoff with +/-20% jitter
      const exponential = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
      const jitter = exponential * (0.8 + Math.random() * 0.4);
      await sleep(Math.round(jitter));
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', onParentAbort);
    }
  }

  throw lastError;
};
