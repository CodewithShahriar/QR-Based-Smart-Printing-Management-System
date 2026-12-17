import mongoose, { Schema, Document } from 'mongoose';
import { ColorMode, DuplexMode, JobStatus, PaymentStatus, PriceBreakdown } from '@qr-print/shared';

export interface IPrintJob extends Document {
  orderId: string;
  customerId?: string;
  shopId: mongoose.Types.ObjectId;
  originalFilename: string;
  storedFilename: string;
  fileSizeBytes: number;
  totalPages: number;
  selectedPagesRange: string;
  selectedPagesList: number[];
  copies: number;
  colorMode: ColorMode;
  duplexMode: DuplexMode;
  priceBreakdown: PriceBreakdown;
  status: JobStatus;
  paymentStatus: PaymentStatus;
  isTestJob?: boolean;
  isDemoData?: boolean;
  assignedPrinterId?: mongoose.Types.ObjectId | null;
  assignedPrinterName?: string | null;
  assignedPrinterNumber?: string | null;
  printProgressPercent: number;
  failureReason?: string | null;
  customerNote?: string;
  downloadToken?: string | null;
  downloadTokenExpiresAt?: Date | null;
  sentToPrinterAt?: Date | null;
  completedAt?: Date | null;
  fileDeletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PrintJobSchema = new Schema<IPrintJob>(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, index: true },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    originalFilename: { type: String, required: true },
    storedFilename: { type: String, required: true },
    fileSizeBytes: { type: Number, required: true },
    totalPages: { type: Number, required: true, min: 1 },
    selectedPagesRange: { type: String, default: 'all' },
    selectedPagesList: { type: [Number], required: true },
    copies: { type: Number, default: 1, min: 1, max: 100 },
    colorMode: { type: String, enum: ['bw', 'color'], default: 'bw' },
    duplexMode: { type: String, enum: ['single', 'double'], default: 'single' },
    priceBreakdown: {
      selectedPages: { type: Number, required: true },
      copies: { type: Number, required: true },
      printedSides: { type: Number, required: true },
      physicalSheets: { type: Number, required: true },
      ratePerSideBdt: { type: Number, required: true },
      totalAmountBdt: { type: Number, required: true },
      colorMode: { type: String, enum: ['bw', 'color'], required: true },
      duplexMode: { type: String, enum: ['single', 'double'], required: true },
    },
    status: {
      type: String,
      enum: [
        'uploaded',
        'awaiting_payment',
        'paid',
        'queued',
        'printing',
        'sent_to_printer',
        'completed',
        'failed',
        'cancelled',
      ],
      default: 'uploaded',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'verified', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    isTestJob: { type: Boolean, default: false, index: true },
    isDemoData: { type: Boolean, default: false, index: true },
    assignedPrinterId: { type: Schema.Types.ObjectId, ref: 'PrinterDevice', default: null },
    assignedPrinterName: { type: String, default: null },
    assignedPrinterNumber: { type: String, default: null },
    printProgressPercent: { type: Number, min: 0, max: 100, default: 0 },
    failureReason: { type: String, default: null },
    customerNote: { type: String, default: '' },
    downloadToken: { type: String, default: null },
    downloadTokenExpiresAt: { type: Date, default: null },
    sentToPrinterAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    fileDeletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

PrintJobSchema.index({ shopId: 1, createdAt: -1 });
PrintJobSchema.index({ status: 1, paymentStatus: 1 });

export const PrintJob = mongoose.model<IPrintJob>('PrintJob', PrintJobSchema);
