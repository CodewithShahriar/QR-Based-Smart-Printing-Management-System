import bcrypt from 'bcryptjs';
import { Shop } from './models/Shop';
import { AdminUser } from './models/AdminUser';
import { env } from './config/env';
import { DEFAULT_PRICING } from '@qr-print/shared';

export async function ensureSeeded(): Promise<void> {
  let shop = await Shop.findOne({ slug: 'smartprint-dhaka' });
  if (!shop) {
    shop = await Shop.create({
      name: 'SmartPrint Dhaka (Demo Shop)',
      slug: 'smartprint-dhaka',
      address: 'Nilkhet, Dhaka 1205, Bangladesh',
      phone: '+880 1700-000000',
      publicUrl: env.publicWebUrl,
      pricing: DEFAULT_PRICING,
      fileRetentionHours: env.fileRetentionHours,
    });
  }

  const existingAdmin = await AdminUser.findOne({ email: env.adminEmail.toLowerCase() });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.adminPassword, 10);
    await AdminUser.create({
      email: env.adminEmail.toLowerCase(),
      passwordHash,
      name: 'Shop Owner',
      role: 'owner',
      shopId: shop._id,
    });
  }
}

if (require.main === module) {
  import('mongoose').then(async ({ default: mongoose }) => {
    await mongoose.connect(env.mongodbUri);
    await ensureSeeded();
    console.log('Seed completed successfully.');
    await mongoose.disconnect();
  });
}
