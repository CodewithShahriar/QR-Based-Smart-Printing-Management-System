import bcrypt from 'bcryptjs';
import { Shop } from './models/Shop';
import { AdminUser } from './models/AdminUser';
import { PrinterDevice } from './models/PrinterDevice';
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

  const demoPrinters: Array<{
    printerNumber: string;
    model: string;
    name: string;
    systemName: string;
    status: 'online' | 'offline';
    technology: string;
    paperSize: string;
    connectionType: string;
    printSpeedPpm: number;
    supportsColor: boolean;
    supportsDuplex: boolean;
  }> = [
    {
      printerNumber: 'PRN-01',
      model: 'SmartPrint Mono L420',
      name: 'Printer 01 · SmartPrint Mono L420',
      systemName: 'SMARTPRINT_DEMO_01',
      status: 'online',
      technology: 'Monochrome laser',
      paperSize: 'A4',
      connectionType: 'USB + Ethernet',
      printSpeedPpm: 32,
      supportsColor: false,
      supportsDuplex: true,
    },
    {
      printerNumber: 'PRN-02',
      model: 'SmartPrint ColorJet C310',
      name: 'Printer 02 · SmartPrint ColorJet C310',
      systemName: 'SMARTPRINT_DEMO_02',
      status: 'online',
      technology: 'Color inkjet',
      paperSize: 'A4',
      connectionType: 'Wi-Fi + USB',
      printSpeedPpm: 18,
      supportsColor: true,
      supportsDuplex: true,
    },
    {
      printerNumber: 'PRN-03',
      model: 'SmartPrint Office M220',
      name: 'Printer 03 · SmartPrint Office M220',
      systemName: 'SMARTPRINT_DEMO_03',
      status: 'offline',
      technology: 'Monochrome laser',
      paperSize: 'A4',
      connectionType: 'USB',
      printSpeedPpm: 24,
      supportsColor: false,
      supportsDuplex: true,
    },
  ];

  for (const printer of demoPrinters) {
    await PrinterDevice.findOneAndUpdate(
      { shopId: shop._id, agentId: 'demo-simulator', systemName: printer.systemName },
      {
        $setOnInsert: {
          ...printer,
          shopId: shop._id,
          agentId: 'demo-simulator',
          isDefault: printer.printerNumber === 'PRN-01',
          isSimulated: true,
          lastSeenAt: new Date(),
          lastError: null,
        },
      },
      { upsert: true, new: true }
    );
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
