import { SizeBand } from '../api/types';

export const formatRelativeTime = (timestampMs: number | null, nowMs: number = Date.now()): string => {
  if (timestampMs === null || !Number.isFinite(timestampMs) || timestampMs <= 0) {
    return 'Never synced';
  }

  const diffMs = Math.max(0, nowMs - timestampMs);
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return 'Last synced just now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `Last synced ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `Last synced ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  }

  const days = Math.floor(hours / 24);
  return `Last synced ${days} ${days === 1 ? 'day' : 'days'} ago`;
};

export const formatRange = (
  min: number | null,
  max: number | null,
  unit: string,
  fallback: string = 'Not recorded'
): string => {
  if (min !== null && max !== null) {
    return min === max ? `${min} ${unit}` : `${min}–${max} ${unit}`;
  }
  if (min !== null) return `${min}+ ${unit}`;
  if (max !== null) return `Up to ${max} ${unit}`;
  return fallback;
};

export const computeAverageWeightKg = (
  maleMin: number | null,
  maleMax: number | null,
  femaleMin: number | null,
  femaleMax: number | null
): number | null => {
  const values: number[] = [];
  if (maleMin !== null && maleMax !== null) {
    values.push((maleMin + maleMax) / 2);
  } else if (maleMin !== null) {
    values.push(maleMin);
  } else if (maleMax !== null) {
    values.push(maleMax);
  }

  if (femaleMin !== null && femaleMax !== null) {
    values.push((femaleMin + femaleMax) / 2);
  } else if (femaleMin !== null) {
    values.push(femaleMin);
  } else if (femaleMax !== null) {
    values.push(femaleMax);
  }

  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 10) / 10;
};

export const deriveSizeBand = (avgWeightKg: number | null): SizeBand => {
  if (avgWeightKg === null || !Number.isFinite(avgWeightKg)) return 'unknown';
  if (avgWeightKg < 10) return 'small';
  if (avgWeightKg < 25) return 'medium';
  if (avgWeightKg < 45) return 'large';
  return 'giant';
};

export const formatSizeBandLabel = (band: SizeBand): string => {
  switch (band) {
    case 'small':
      return 'Small (<10 kg)';
    case 'medium':
      return 'Medium (10–24 kg)';
    case 'large':
      return 'Large (25–44 kg)';
    case 'giant':
      return 'Giant (45+ kg)';
    case 'unknown':
      return 'Size N/A';
  }
};

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
};

export const formatTitleCase = (value: string): string => {
  return value
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};
