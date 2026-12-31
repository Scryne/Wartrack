import { describe, expect, it } from 'vitest';
import { reliefStep } from '../Relief';

describe('reliefStep', () => {
  it('opens a laptop on the lightest image and sharpens it on zoom', () => {
    expect(reliefStep(1750, 1)).toBe(0);
    expect(reliefStep(2300, 1)).toBe(1);
    expect(reliefStep(4000, 1)).toBe(2);
    expect(reliefStep(90_000, 1)).toBe(2);
  });

  it('counts the screen density, and stops at the second image on a phone', () => {
    expect(reliefStep(800, 3, 2)).toBe(1);
    expect(reliefStep(9000, 3, 2)).toBe(1);
  });
});
