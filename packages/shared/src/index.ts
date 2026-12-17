export type JobStatus =
  | 'uploaded'
  | 'awaiting_payment'
  | 'paid'
  | 'queued'
  | 'printing'
  | 'sent_to_printer'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'verified' | 'failed' | 'refunded';

export type ColorMode = 'bw' | 'color';
export type DuplexMode = 'single' | 'double';

export type PrinterStatus = 'online' | 'offline' | 'unknown' | 'error';

export interface PricingConfig {
  bwPerSideBdt: number;
  colorPerSideBdt: number;
}

export const DEFAULT_PRICING: PricingConfig = {
  bwPerSideBdt: 2,
  colorPerSideBdt: 10,
};

export interface PriceBreakdown {
  selectedPages: number;
  copies: number;
  printedSides: number;
  physicalSheets: number;
  ratePerSideBdt: number;
  totalAmountBdt: number;
  colorMode: ColorMode;
  duplexMode: DuplexMode;
}

export const LEGAL_JOB_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  uploaded: ['awaiting_payment', 'cancelled'],
  awaiting_payment: ['paid', 'failed', 'cancelled'],
  paid: ['queued', 'cancelled'],
  queued: ['printing', 'cancelled', 'failed'],
  printing: ['sent_to_printer', 'completed', 'failed', 'cancelled'],
  sent_to_printer: ['completed', 'failed'],
  completed: [],
  failed: ['queued', 'cancelled'],
  cancelled: [],
};

export function canTransitionJobStatus(from: JobStatus, to: JobStatus): boolean {
  return LEGAL_JOB_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface PageRangeResult {
  valid: boolean;
  pages: number[];
  error?: string;
}

/**
 * Parses a page range string like "1-3, 5, 7-9" or "all" against totalPages.
 */
export function parsePageRange(rangeStr: string, totalPages: number): PageRangeResult {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    return { valid: false, pages: [], error: 'Total pages must be at least 1.' };
  }

  const trimmed = rangeStr.trim().toLowerCase();
  if (!trimmed || trimmed === 'all') {
    const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
    return { valid: true, pages };
  }

  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) {
    return { valid: false, pages: [], error: 'Page range cannot be empty.' };
  }

  const pageSet = new Set<number>();

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const page = Number(part);
      if (page < 1 || page > totalPages) {
        return {
          valid: false,
          pages: [],
          error: `Page ${page} is out of range (1-${totalPages}).`,
        };
      }
      pageSet.add(page);
    } else if (/^\d+-\d+$/.test(part)) {
      const [startStr, endStr] = part.split('-');
      const start = Number(startStr);
      const end = Number(endStr);
      if (start < 1 || end > totalPages || start > end) {
        return {
          valid: false,
          pages: [],
          error: `Invalid page range "${part}" for document with ${totalPages} pages.`,
        };
      }
      for (let p = start; p <= end; p++) {
        pageSet.add(p);
      }
    } else {
      return {
        valid: false,
        pages: [],
        error: `Invalid page range token "${part}". Use numbers and ranges like "1-3, 5".`,
      };
    }
  }

  const sorted = Array.from(pageSet).sort((a, b) => a - b);
  return { valid: true, pages: sorted };
}

/**
 * Calculates print job price on both frontend and backend.
 * Backend always re-computes authoritatively.
 */
export function calculatePrintPrice(params: {
  selectedPagesCount: number;
  copies: number;
  colorMode: ColorMode;
  duplexMode: DuplexMode;
  pricing?: PricingConfig;
}): PriceBreakdown {
  const { selectedPagesCount, copies, colorMode, duplexMode, pricing = DEFAULT_PRICING } = params;

  if (!Number.isInteger(selectedPagesCount) || selectedPagesCount < 1) {
    throw new Error('Selected pages count must be at least 1.');
  }
  if (!Number.isInteger(copies) || copies < 1 || copies > 100) {
    throw new Error('Copies must be an integer between 1 and 100.');
  }

  const ratePerSideBdt = colorMode === 'color' ? pricing.colorPerSideBdt : pricing.bwPerSideBdt;
  // Each selected page is 1 printed side, regardless of single or double-sided.
  // Double-sided reduces physical sheets (up to 2 printed sides per sheet).
  const printedSides = selectedPagesCount * copies;
  const sheetsPerCopy = duplexMode === 'double' ? Math.ceil(selectedPagesCount / 2) : selectedPagesCount;
  const physicalSheets = sheetsPerCopy * copies;
  const totalAmountBdt = printedSides * ratePerSideBdt;

  return {
    selectedPages: selectedPagesCount,
    copies,
    printedSides,
    physicalSheets,
    ratePerSideBdt,
    totalAmountBdt,
    colorMode,
    duplexMode,
  };
}
