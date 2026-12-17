import mongoose, { Schema, Document } from 'mongoose';
import { PaymentStatus } from '@qr-print/shared';

export interface IPaymentTransaction extends Document {
  shopId: mongoose.Types.ObjectId;
  jobId: mongoose.Types.ObjectId;
  orderId: string;
  amountBdt: number;
  provider: 'demo_simulator' | 'bkash' | 'nagad' | 'sslcommerz';
  isDemo: boolean;
  status: PaymentStatus;
  idempotencyKey: string;
  scenario?: 'success' | 'failure';
  transactionRef: string;
  failureReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentTransactionSchema = new Schema<IPaymentTransaction>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'PrintJob', required: true, index: true },
    orderId: { type: String, required: true, index: true },
    amountBdt: { type: Number, required: true, min: 0 },
    provider: {
      type: String,
      enum: ['demo_simulator', 'bkash', 'nagad', 'sslcommerz'],
      default: 'demo_simulator',
    },
    isDemo: { type: Boolean, default: true, required: true },
    status: {
      type: String,
      enum: ['pending', 'verified', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    idempotencyKey: { type: String, required: true, unique: true },
    scenario: { type: String, enum: ['success', 'failure'] },
    transactionRef: { type: String, required: true, unique: true },
    failureReason: { type: String, default: null },
  },
  { timestamps: true }
);

PaymentTransactionSchema.index({ shopId: 1, createdAt: -1 });

export const PaymentTransaction = mongoose.model<IPaymentTransaction>(
  'PaymentTransaction',
  PaymentTransactionSchema
);
