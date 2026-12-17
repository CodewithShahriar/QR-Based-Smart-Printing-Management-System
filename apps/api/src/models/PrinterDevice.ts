import mongoose, { Schema, Document } from 'mongoose';
import { PrinterStatus } from '@qr-print/shared';

export interface IPrinterDevice extends Document {
  shopId: mongoose.Types.ObjectId;
  agentId: string;
  name: string;
  model?: string;
  printerNumber?: string;
  systemName: string;
  status: PrinterStatus;
  isDefault: boolean;
  supportsDuplex: boolean;
  supportsColor: boolean;
  isSimulated: boolean;
  technology?: string;
  paperSize?: string;
  connectionType?: string;
  printSpeedPpm?: number;
  lastSeenAt: Date | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const PrinterDeviceSchema = new Schema<IPrinterDevice>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    agentId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    model: { type: String, default: '' },
    printerNumber: { type: String, default: '' },
    systemName: { type: String, required: true },
    status: {
      type: String,
      enum: ['online', 'offline', 'unknown', 'error'],
      default: 'unknown',
    },
    isDefault: { type: Boolean, default: false },
    supportsDuplex: { type: Boolean, default: false },
    supportsColor: { type: Boolean, default: true },
    isSimulated: { type: Boolean, default: false },
    technology: { type: String, default: '' },
    paperSize: { type: String, default: 'A4' },
    connectionType: { type: String, default: '' },
    printSpeedPpm: { type: Number, default: 0 },
    lastSeenAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true }
);

PrinterDeviceSchema.index({ shopId: 1, agentId: 1, systemName: 1 }, { unique: true });

export const PrinterDevice = mongoose.model<IPrinterDevice>(
  'PrinterDevice',
  PrinterDeviceSchema
);
