import { describe, it, expect } from 'vitest';
import {
  calculatePrintPrice,
  parsePageRange,
  canTransitionJobStatus,
} from '@qr-print/shared';

describe('Pricing & Page Range Validation', () => {
  it('calculates B&W single-sided price correctly', () => {
    const res = calculatePrintPrice({
      selectedPagesCount: 5,
      copies: 2,
      colorMode: 'bw',
      duplexMode: 'single',
    });
    expect(res.printedSides).toBe(10);
    expect(res.physicalSheets).toBe(10);
    expect(res.totalAmountBdt).toBe(20);
  });

  it('calculates Color double-sided price and physical sheets correctly', () => {
    const res = calculatePrintPrice({
      selectedPagesCount: 5,
      copies: 2,
      colorMode: 'color',
      duplexMode: 'double',
    });
    expect(res.printedSides).toBe(10);
    expect(res.physicalSheets).toBe(6); // ceil(5/2) * 2
    expect(res.totalAmountBdt).toBe(100);
  });

  it('parses valid custom page ranges and rejects out-of-range pages', () => {
    const ok = parsePageRange('1-3, 5', 6);
    expect(ok.valid).toBe(true);
    expect(ok.pages).toEqual([1, 2, 3, 5]);

    const bad = parsePageRange('1-10', 6);
    expect(bad.valid).toBe(false);
  });
});

describe('Job State Transitions', () => {
  it('allows legal transitions and blocks illegal ones', () => {
    expect(canTransitionJobStatus('paid', 'queued')).toBe(true);
    expect(canTransitionJobStatus('uploaded', 'printing')).toBe(false);
    expect(canTransitionJobStatus('awaiting_payment', 'queued')).toBe(false);
    expect(canTransitionJobStatus('completed', 'failed')).toBe(false);
  });
});
