import mongoose, { Schema, Document } from 'mongoose';
import { DEFAULT_PRICING, PricingConfig } from '@qr-print/shared';

export interface IShop extends Document {
  name: string;
  slug: string;
  address: string;
  phone: string;
  publicUrl: string;
  pricing: PricingConfig;
  fileRetentionHours: number;
  createdAt: Date;
  updatedAt: Date;
}

const ShopSchema = new Schema<IShop>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    address: { type: String, default: 'Dhaka, Bangladesh' },
    phone: { type: String, default: '+880 1700-000000' },
    publicUrl: { type: String, required: true },
    pricing: {
      bwPerSideBdt: { type: Number, default: DEFAULT_PRICING.bwPerSideBdt, min: 0.5 },
      colorPerSideBdt: { type: Number, default: DEFAULT_PRICING.colorPerSideBdt, min: 1 },
    },
    fileRetentionHours: { type: Number, default: 24, min: 1 },
  },
  { timestamps: true }
);

export const Shop = mongoose.model<IShop>('Shop', ShopSchema);
