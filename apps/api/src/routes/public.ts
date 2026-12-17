import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import QRCode from 'qrcode';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  calculatePrintPrice,
  parsePageRange,
  canTransitionJobStatus,
} from '@qr-print/shared';
import { env } from '../config/env';
import { Shop } from '../models/Shop';
import { PrintJob } from '../models/PrintJob';
import { PrintEvent } from '../models/PrintEvent';
import { inspectPdfFile, safeDeleteFile } from '../services/pdfService';
import { processDemoPayment } from '../services/paymentService';
import { emitEvent } from '../services/socketService';

const router = Router();

fs.mkdirSync(env.uploadDir, { recursive: true });

// GET /api/public/qr - QR target for the customer start screen
router.get('/qr', async (_req, res) => {
  const shop = await Shop.findOne();
  const targetUrl = new URL('/upload', shop?.publicUrl || env.publicWebUrl).toString();
  const qrDataUrl = await QRCode.toDataURL(targetUrl, {
    width: 360,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
  res.json({ targetUrl, qrDataUrl });
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many file uploads from this IP. Please try again shortly.' },
});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    cb(null, `${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.maxFileSizeMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === 'application/pdf';
    const isPdfExt = path.extname(file.originalname).toLowerCase() === '.pdf';
    if (!isPdfMime && !isPdfExt) {
      cb(new Error('Only PDF files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

// GET /api/public/shop
router.get('/shop', async (_req, res) => {
  const shop = await Shop.findOne();
  if (!shop) {
    res.status(404).json({ error: 'Shop configuration not found.' });
    return;
  }
  res.json({
    id: shop._id,
    name: shop.name,
    slug: shop.slug,
    address: shop.address,
    phone: shop.phone,
    pricing: shop.pricing,
    maxFileSizeMb: env.maxFileSizeMb,
  });
});

// POST /api/public/jobs/upload
router.post('/jobs/upload', uploadLimiter, upload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please select a PDF file to upload.' });
    return;
  }

  const filePath = req.file.path;
  try {
    const shop = await Shop.findOne();
    if (!shop) {
      await safeDeleteFile(filePath);
      res.status(500).json({ error: 'Shop is not initialized.' });
      return;
    }

    const inspection = await inspectPdfFile(filePath);
    if (!inspection.valid) {
      await safeDeleteFile(filePath);
      res.status(400).json({ error: inspection.error || 'Invalid PDF file.' });
      return;
    }

    const totalPages = inspection.pageCount;
    const allPages = Array.from({ length: totalPages }, (_, i) => i + 1);
    const priceBreakdown = calculatePrintPrice({
      selectedPagesCount: totalPages,
      copies: 1,
      colorMode: 'bw',
      duplexMode: 'single',
      pricing: shop.pricing,
    });

    const orderId = `PRT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const job = await PrintJob.create({
      orderId,
      shopId: shop._id,
      originalFilename: req.file.originalname,
      storedFilename: req.file.filename,
      fileSizeBytes: req.file.size,
      totalPages,
      selectedPagesRange: 'all',
      selectedPagesList: allPages,
      copies: 1,
      colorMode: 'bw',
      duplexMode: 'single',
      priceBreakdown,
      status: 'uploaded',
      paymentStatus: 'pending',
    });

    await PrintEvent.create({
      shopId: shop._id,
      jobId: job._id,
      orderId: job.orderId,
      actorType: 'customer',
      eventType: 'job_uploaded',
      message: `PDF uploaded (${totalPages} pages).`,
    });

    res.status(201).json({
      job: {
        id: job._id,
        orderId: job.orderId,
        originalFilename: job.originalFilename,
        fileSizeBytes: job.fileSizeBytes,
        totalPages: job.totalPages,
        selectedPagesRange: job.selectedPagesRange,
        selectedPagesCount: job.selectedPagesList.length,
        copies: job.copies,
        colorMode: job.colorMode,
        duplexMode: job.duplexMode,
        priceBreakdown: job.priceBreakdown,
        status: job.status,
        paymentStatus: job.paymentStatus,
      },
    });
  } catch (err) {
    await safeDeleteFile(filePath);
    const msg = err instanceof Error ? err.message : 'Upload failed.';
    res.status(500).json({ error: msg });
  }
});

// GET /api/public/jobs/:orderId/pdf - Stream PDF for preview
router.get('/jobs/:orderId/pdf', async (req, res) => {
  const job = await PrintJob.findOne({ orderId: req.params.orderId });
  if (!job || job.fileDeletedAt) {
    res.status(404).json({ error: 'PDF file not found or expired.' });
    return;
  }
  const filePath = path.join(env.uploadDir, job.storedFilename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'PDF file missing on server.' });
    return;
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(job.originalFilename)}"`);
  fs.createReadStream(filePath).pipe(res);
});

const configureSchema = z.object({
  selectedPagesRange: z.string().default('all'),
  copies: z.number().int().min(1).max(100),
  colorMode: z.enum(['bw', 'color']),
  duplexMode: z.enum(['single', 'double']),
  customerNote: z.string().max(300).optional(),
});

// PATCH /api/public/jobs/:orderId/configure
router.patch('/jobs/:orderId/configure', async (req, res) => {
  const parsed = configureSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid print options.' });
    return;
  }

  const job = await PrintJob.findOne({ orderId: req.params.orderId });
  if (!job) {
    res.status(404).json({ error: 'Print job not found.' });
    return;
  }

  if (job.paymentStatus === 'verified') {
    res.status(400).json({ error: 'Cannot modify options after payment is verified.' });
    return;
  }

  const shop = await Shop.findById(job.shopId);
  if (!shop) {
    res.status(500).json({ error: 'Shop not found.' });
    return;
  }

  const rangeResult = parsePageRange(parsed.data.selectedPagesRange, job.totalPages);
  if (!rangeResult.valid) {
    res.status(400).json({ error: rangeResult.error });
    return;
  }

  const priceBreakdown = calculatePrintPrice({
    selectedPagesCount: rangeResult.pages.length,
    copies: parsed.data.copies,
    colorMode: parsed.data.colorMode,
    duplexMode: parsed.data.duplexMode,
    pricing: shop.pricing,
  });

  job.selectedPagesRange = parsed.data.selectedPagesRange.trim() || 'all';
  job.selectedPagesList = rangeResult.pages;
  job.copies = parsed.data.copies;
  job.colorMode = parsed.data.colorMode;
  job.duplexMode = parsed.data.duplexMode;
  job.priceBreakdown = priceBreakdown;
  if (parsed.data.customerNote !== undefined) {
    job.customerNote = parsed.data.customerNote;
  }
  if (canTransitionJobStatus(job.status, 'awaiting_payment')) {
    job.status = 'awaiting_payment';
  }

  await job.save();

  res.json({
    job: {
      id: job._id,
      orderId: job.orderId,
      originalFilename: job.originalFilename,
      totalPages: job.totalPages,
      selectedPagesRange: job.selectedPagesRange,
      selectedPagesCount: job.selectedPagesList.length,
      copies: job.copies,
      colorMode: job.colorMode,
      duplexMode: job.duplexMode,
      priceBreakdown: job.priceBreakdown,
      status: job.status,
      paymentStatus: job.paymentStatus,
      customerNote: job.customerNote,
    },
  });
});

const demoPaymentSchema = z.object({
  scenario: z.enum(['success', 'failure']),
  idempotencyKey: z.string().min(8).max(128),
});

// POST /api/public/jobs/:orderId/demo-payment
router.post('/jobs/:orderId/demo-payment', async (req, res) => {
  const parsed = demoPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment request.' });
    return;
  }

  const job = await PrintJob.findOne({ orderId: req.params.orderId });
  if (!job) {
    res.status(404).json({ error: 'Print job not found.' });
    return;
  }

  const result = await processDemoPayment({
    job,
    scenario: parsed.data.scenario,
    idempotencyKey: parsed.data.idempotencyKey,
  });

  emitEvent('job:updated', {
    orderId: result.job.orderId,
    status: result.job.status,
    paymentStatus: result.job.paymentStatus,
  });

  if (result.transaction.status === 'verified') {
    emitEvent('job:created', {
      orderId: result.job.orderId,
      amountBdt: result.transaction.amountBdt,
    });
  }

  res.json({
    alreadyProcessed: result.alreadyProcessed,
    transaction: {
      transactionRef: result.transaction.transactionRef,
      status: result.transaction.status,
      amountBdt: result.transaction.amountBdt,
      isDemo: result.transaction.isDemo,
      provider: result.transaction.provider,
      failureReason: result.transaction.failureReason,
    },
    job: {
      orderId: result.job.orderId,
      status: result.job.status,
      paymentStatus: result.job.paymentStatus,
      priceBreakdown: result.job.priceBreakdown,
    },
  });
});

// GET /api/public/jobs/:orderId
router.get('/jobs/:orderId', async (req, res) => {
  const job = await PrintJob.findOne({ orderId: req.params.orderId });
  if (!job) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const queuePosition =
    job.status === 'paid' || job.status === 'queued'
      ? await PrintJob.countDocuments({
          shopId: job.shopId,
          isTestJob: { $ne: true },
          status: { $in: ['paid', 'queued', 'printing'] },
          createdAt: { $lte: job.createdAt },
        })
      : 0;

  res.json({
    orderId: job.orderId,
    originalFilename: job.originalFilename,
    totalPages: job.totalPages,
    selectedPagesRange: job.selectedPagesRange,
    selectedPagesCount: job.selectedPagesList.length,
    copies: job.copies,
    colorMode: job.colorMode,
    duplexMode: job.duplexMode,
    priceBreakdown: job.priceBreakdown,
    status: job.status,
    paymentStatus: job.paymentStatus,
    assignedPrinterName: job.assignedPrinterName,
    assignedPrinterNumber: job.assignedPrinterNumber,
    printProgressPercent: job.printProgressPercent,
    failureReason: job.failureReason,
    queuePosition,
    createdAt: job.createdAt,
  });
});

export default router;
