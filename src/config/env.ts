const parsePositiveInt = (raw: string | undefined, fallback: number): number => {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export interface AppEnv {
  dogApiBaseUrl: string;
  breedsPageSize: number;
  apiTimeoutMs: number;
  apiMaxRetries: number;
  imageCacheMaxBytes: number;
  syncStaleMs: number;
}

const rawBaseUrl =
  process.env.EXPO_PUBLIC_DOG_API_BASE_URL?.trim() || 'https://dogapi.dog/api/v2';

export const ENV: AppEnv = {
  dogApiBaseUrl: rawBaseUrl.replace(/\/+$/, ''),
  breedsPageSize: parsePositiveInt(process.env.EXPO_PUBLIC_BREEDS_PAGE_SIZE, 48),
  apiTimeoutMs: parsePositiveInt(process.env.EXPO_PUBLIC_API_TIMEOUT_MS, 12000),
  apiMaxRetries: parsePositiveInt(process.env.EXPO_PUBLIC_API_MAX_RETRIES, 3),
  imageCacheMaxBytes:
    parsePositiveInt(process.env.EXPO_PUBLIC_IMAGE_CACHE_MAX_MB, 50) * 1024 * 1024,
  syncStaleMs:
    parsePositiveInt(process.env.EXPO_PUBLIC_SYNC_STALE_MINUTES, 60) * 60 * 1000,
};
