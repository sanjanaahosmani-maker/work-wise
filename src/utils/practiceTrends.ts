import type { ActivityTrendPoint } from '../types';

export type { ActivityTrendPoint };

/**
 * Fallback helper when analytics endpoint is unavailable:
 * returns an empty array rather than fabricated baseline data.
 */
export function buildPracticeTrendSeries(): ActivityTrendPoint[] {
  return [];
}
