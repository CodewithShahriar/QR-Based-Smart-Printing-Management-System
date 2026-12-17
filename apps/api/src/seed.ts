import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Shop } from './models/Shop';
import { AdminUser } from './models/AdminUser';
import { PrinterDevice } from './models/PrinterDevice';
import { PrintJob } from './models/PrintJob';
import { PaymentTransaction } from './models/PaymentTransaction';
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
  shop.name = 'Smart QR-Based Printing Management System';
  shop.address = 'Boteshwar Bazar, Sylhet';
  await shop.save();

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

  await seedDemoPrintHistory(shop._id);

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

async function seedDemoPrintHistory(
  shopId: mongoose.Types.ObjectId
): Promise<void> {
  const printers = await PrinterDevice.find({ shopId, agentId: 'demo-simulator' }).sort({ printerNumber: 1 });
  if (printers.length === 0) return;

  const previewFilename = 'demo-history-preview.pdf';
  const previewPath = path.join(env.uploadDir, previewFilename);
  if (!fs.existsSync(previewPath)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595.28, 841.89]);
    const font = await pdf.embedFont(StandardFonts.HelveticaBold);
    page.drawText('Smart QR Print - Demo History Sample', { x: 64, y: 750, size: 18, font, color: rgb(0.15, 0.2, 0.35) });
    page.drawText('This document represents seeded historical demo output.', { x: 64, y: 715, size: 11, color: rgb(0.35, 0.4, 0.5) });
    fs.writeFileSync(previewPath, await pdf.save());
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const rowsPerDay = [3, 5, 4, 6, 3, 5, 4];
  const pricing = (await Shop.findById(shopId))?.pricing;
  if (!pricing) return;

  for (let dayOffset = 1; dayOffset <= rowsPerDay.length; dayOffset += 1) {
    const day = new Date(today);
    day.setDate(today.getDate() - dayOffset);
    const count = rowsPerDay[dayOffset - 1];

    for (let index = 0; index < count; index += 1) {
      const orderId = `DEMO-HIST-${day.toISOString().slice(0, 10).replaceAll('-', '')}-${String(index + 1).padStart(2, '0')}`;
      const selectedPages = 1 + ((dayOffset * 3 + index * 2) % 8);
      const copies = 1 + ((dayOffset + index) % 2);
      const printedSides = selectedPages * copies;
      const colorMode = (dayOffset + index) % 4 === 0 ? 'color' : 'bw';
      const duplexMode = (dayOffset + index) % 3 === 0 ? 'double' : 'single';
      const physicalSheets = duplexMode === 'double' ? Math.ceil(printedSides / 2) : printedSides;
      const ratePerSideBdt = colorMode === 'color' ? pricing.colorPerSideBdt : pricing.bwPerSideBdt;
      const totalAmountBdt = printedSides * ratePerSideBdt;
      const printer = printers[(dayOffset * 2 + index) % printers.length];
      const createdAt = new Date(day);
      createdAt.setHours(9 + ((index * 2 + dayOffset) % 10), (index * 13) % 60, 0, 0);
      const completedAt = new Date(createdAt.getTime() + 3 * 60_000 + index * 60_000);

      await PrintJob.updateOne(
        { orderId },
        {
          $setOnInsert: {
            orderId,
            customerId: `demo-customer-${String((dayOffset * 5 + index) % 23 + 1).padStart(2, '0')}`,
            shopId,
            originalFilename: `Demo history sample ${String(index + 1).padStart(2, '0')}.pdf`,
            storedFilename: previewFilename,
            fileSizeBytes: fs.statSync(previewPath).size,
            totalPages: selectedPages,
            selectedPagesRange: 'all',
            selectedPagesList: Array.from({ length: selectedPages }, (_, pageIndex) => pageIndex + 1),
            copies,
            colorMode,
            duplexMode,
            priceBreakdown: {
              selectedPages,
              copies,
              printedSides,
              physicalSheets,
              ratePerSideBdt,
              totalAmountBdt,
              colorMode,
              duplexMode,
            },
            status: 'completed',
            paymentStatus: 'verified',
            isTestJob: false,
            isDemoData: true,
            assignedPrinterId: printer._id,
            assignedPrinterName: printer.name,
            assignedPrinterNumber: printer.printerNumber,
            printProgressPercent: 100,
            downloadToken: null,
            downloadTokenExpiresAt: null,
            sentToPrinterAt: completedAt,
            completedAt,
            createdAt,
            updatedAt: completedAt,
          },
        },
        { upsert: true, timestamps: false }
      );

      const job = await PrintJob.findOne({ orderId });
      if (!job) continue;
      const idempotencyKey = `demo-history-${orderId}`;
      await PaymentTransaction.updateOne(
        { idempotencyKey },
        {
          $setOnInsert: {
            shopId,
            jobId: job._id,
            orderId,
            amountBdt: totalAmountBdt,
            provider: 'demo_simulator',
            isDemo: true,
            status: 'verified',
            idempotencyKey,
            scenario: 'success',
            transactionRef: `DEMO-HISTORY-${orderId}`,
            createdAt,
            updatedAt: completedAt,
          },
        },
        { upsert: true, timestamps: false }
      );
    }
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
