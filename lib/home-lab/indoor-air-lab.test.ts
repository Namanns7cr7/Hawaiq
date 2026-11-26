import { describe, expect, it } from 'vitest';
import { calculateHomeAirLab } from './indoor-air-lab';

describe('Home Air Lab — Indoor Particulate Mass-Balance & CADR Sizing', () => {
  it('computes exact room volume and required CADR for target ACH', () => {
    const res = calculateHomeAirLab({
      outdoorPm25: 120,
      roomAreaM2: 20,
      ceilingHeightM: 3.0,
      sealing: 'standard',
      cookingSource: 'none',
      budgetTier: 'mid-hepa',
      targetAch: 5,
    });
    expect(res.roomVolumeM3).toBe(60);
    expect(res.requiredCadrM3H).toBe(300);
    expect(res.projectedIndoorPm25).toBeLessThan(res.unmitigatedIndoorPm25);
    expect(res.netReductionPct).toBeGreaterThan(60);
  });

  it('improves indoor PM2.5 reduction monotonically across higher filtration tiers', () => {
    const base = {
      outdoorPm25: 140,
      roomAreaM2: 24,
      ceilingHeightM: 2.8,
      sealing: 'standard' as const,
      cookingSource: 'electric-induction' as const,
      targetAch: 5,
    };

    const zero = calculateHomeAirLab({ ...base, budgetTier: 'zero-cost' });
    const diy = calculateHomeAirLab({ ...base, budgetTier: 'budget-diy' });
    const hepa = calculateHomeAirLab({ ...base, budgetTier: 'mid-hepa' });
    const whole = calculateHomeAirLab({ ...base, budgetTier: 'whole-home' });

    expect(diy.projectedIndoorPm25).toBeLessThan(zero.projectedIndoorPm25);
    expect(hepa.projectedIndoorPm25).toBeLessThan(diy.projectedIndoorPm25);
    expect(whole.projectedIndoorPm25).toBeLessThan(hepa.projectedIndoorPm25);
  });
});
