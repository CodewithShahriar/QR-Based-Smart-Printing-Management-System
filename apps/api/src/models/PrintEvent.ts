import mongoose, { Schema, Document } from 'mongoose';

export interface IPrintEvent extends Document {
  shopId: mongoose.Types.ObjectId;
  jobId?: mongoose.Types.ObjectId;
  orderId?: string;
  actorType: 'customer' | 'admin' | 'agent' | 'system';
  actorId?: string;
  eventType: string;
  message: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const PrintEventSchema = new Schema<IPrintEvent>(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'PrintJob', index: true },
    orderId: { type: String, index: true },
    actorType: {
      type: String,
      enum: ['customer', 'admin', 'agent', 'system'],
      required: true,
    },
    actorId: { type: String },
    eventType: { type: String, required: true },
    message: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

PrintEventSchema.index({ shopId: 1, createdAt: -1 });

export const PrintEvent = mongoose.model<IPrintEvent>('PrintEvent', PrintEventSchema);
