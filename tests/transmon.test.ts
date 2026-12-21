import { describe, expect, it } from 'vitest';
import { transmonLevels } from '../src/quantum/transmon';

describe('tingkat energi transmon', () => {
  it('mendekati rumus Koch: f = akar(8 EJ EC) - EC dan anharmonisitas -EC', () => {
    for (const [ej, ec] of [[25, 0.25], [18, 0.2]]) {
      const { frequency, anharmonicity } = transmonLevels(ej, ec);
      expect(Math.abs(frequency - (Math.sqrt(8 * ej * ec) - ec))).toBeLessThan(0.02);
      expect(Math.abs(anharmonicity + ec)).toBeLessThan(ec * 0.2);
    }
  });

  it('nilai bawaan memberi qubit sekitar 5 GHz dengan anharmonisitas sekitar -0,3 GHz', () => {
    const { frequency, anharmonicity } = transmonLevels(12, 0.3);
    expect(frequency).toBeGreaterThan(4.8);
    expect(frequency).toBeLessThan(5.3);
    expect(anharmonicity).toBeLessThan(-0.28);
    expect(anharmonicity).toBeGreaterThan(-0.4);
  });

  it('tanpa energi Josephson tingkatnya murni muatan', () => {
    expect(transmonLevels(0, 0.3).levels[1]).toBeCloseTo(1.2, 9);
  });
});
