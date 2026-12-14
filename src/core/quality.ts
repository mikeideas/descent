// Quality tiers. Pick once at boot, adapt with measured frame time. Tune numbers during Astra's phase 1.
export type Tier = 'low' | 'medium' | 'high';

export interface QualitySettings {
  pixelRatio: number;
  viewDistance: number; // world units
  treeDensity: number;  // 0 to 1
  shadows: boolean;
}

export const TIERS: Record<Tier, QualitySettings> = {
  low: { pixelRatio: 1, viewDistance: 3000, treeDensity: 0.3, shadows: false },
  medium: { pixelRatio: 1.5, viewDistance: 6000, treeDensity: 0.6, shadows: false },
  high: { pixelRatio: 2, viewDistance: 12000, treeDensity: 1, shadows: true },
};

export function pickTier(): Tier {
  const cores = navigator.hardwareConcurrency ?? 4;
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (mobile || cores <= 4) return 'low';
  return cores >= 12 ? 'high' : 'medium';
}

/** Feed average frame ms every second; returns a tier change or null. */
export function adapt(tier: Tier, avgMs: number): Tier | null {
  if (avgMs > 24 && tier !== 'low') return tier === 'high' ? 'medium' : 'low';
  if (avgMs < 11 && tier !== 'high') return tier === 'low' ? 'medium' : 'high';
  return null;
}
