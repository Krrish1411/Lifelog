import { describe, it, expect } from 'vitest';
import { computeAccessibleInk, contrastRatio } from '../accentEngine';

describe('accentEngine', () => {
  it('picks dark ink for bright yellow with >= 4.5:1 contrast', () => {
    const ink = computeAccessibleInk('#FACC15');
    expect(ink).toBe('#09090B');
    expect(contrastRatio('#FACC15', ink)).toBeGreaterThanOrEqual(4.5);
  });

  it('picks white ink for deep blue with >= 4.5:1 contrast', () => {
    const ink = computeAccessibleInk('#1E3A8A');
    expect(ink).toBe('#FFFFFF');
    expect(contrastRatio('#1E3A8A', ink)).toBeGreaterThanOrEqual(4.5);
  });
});
