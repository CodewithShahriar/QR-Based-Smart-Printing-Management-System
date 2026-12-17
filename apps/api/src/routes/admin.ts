import { Router } from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { canTransitionJobStatus } from '@qr-print/shared';
import { requireAdmin, AuthRequest } from '../middleware/auth';
import { PrintJob } from '../models/PrintJob';
import { PaymentTransaction } from '../models/PaymentTransaction';
import { PrinterDevice } from '../models/PrinterDevice';
import { PrintEvent } from '../models/PrintEvent';
import { Shop } from '../models/Shop';
import { env } from '../config/env';
import { emitEvent } from '../services/socketService';

const router = Router();
router.use(requireAdmin);

// GET /api/admin/overview
router.get('/overview', async (req: AuthRequest, res) => {
  const shopId = req.admin!.shopId;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    todayRevenueAgg,
    todayJobsCount,
    pendingJobs,
    printingJobs,
    completedJobs,
    failedOrCancelledJobs,
    printedSidesAgg,
    printers,
  ] = await Promise.all([
    PaymentTransaction.aggregate([
      {
        $match: {
          shopId: new (require('mongoose').Types.ObjectId)(shopId),
          status: 'verified',
          createdAt: { $gte: startOfToday },
        },
      },
      { $group: { _id: null, total: { $sum: '$amountBdt' } } },
    ]),
    PrintJob.countDocuments({ shopId, createdAt: { $gte: startOfToday } }),
    PrintJob.countDocuments({ shopId, status: { $in: ['paid', 'queued'] } }),
    PrintJob.countDocuments({ shopId, status: { $in: ['printing', 'sent_to_printer'] } }),
    PrintJob.countDocuments({ shopId, status: 'completed' }),
    PrintJob.countDocuments({ shopId, status: { $in: ['failed', 'cancelled'] } }),
    PrintJob.aggregate([
      {
        $match: {
          shopId: new (require('mongoose').Types.ObjectId)(shopId),
          paymentStatus: 'verified',
        },
      },
      { $group: { _id: null, totalSides: { $sum: '$priceBreakdown.printedSides' } } },
    ]),
    PrinterDevice.find({ shopId }),
  ]);

  const onlinePrinters = printers.filter((p) => p.status === 'online').length;

  res.json({
    todayRevenueDemoBdt: todayRevenueAgg[0]?.total || 0,
    todayJobsCount,
    pendingJobs,
    printingJobs,
    completedJobs,
    failedOrCancelledJobs,
    totalPrintedSides: printedSidesAgg[0]?.totalSides || 0,
    printerSummary: {
      total: printers.length,
      online: onlinePrinters,
    },
  });
});

// GET /api/admin/jobs
router.get('/jobs', async (req: AuthRequest, res) => {
  const shopId = req.admin!.shopId;
  const { search, status, paymentStatus } = req.query;

  const filter: Record<string, unknown> = { shopId };
  if (typeof status === 'string' && status && status !== 'all') {
    filter.status = status;
  }
  if (typeof paymentStatus === 'string' && paymentStatus && paymentStatus !== 'all') {
    filter.paymentStatus = paymentStatus;
  }
  if (typeof search === 'string' && search.trim()) {
    const q = search.trim();
    filter.$or = [
      { orderId: { $regex: q, $options: 'i' } },
      { originalFilename: { $regex: q, $options: 'i' } },
    ];
  }

  const jobs = await PrintJob.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json({ jobs });
});

// GET /api/admin/jobs/:orderId
router.get('/jobs/:orderId', async (req: AuthRequest, res) => {
  const job = await PrintJob.findOne({
    orderId: req.params.orderId,
    shopId: req.admin!.shopId,
  });
  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }
  const events = await PrintEvent.find({ jobId: job._id }).sort({ createdAt: -1 });
  res.json({ job, events });
});

// POST /api/admin/jobs/:orderId/assign-printer
router.post('/jobs/:orderId/assign-printer', async (req: AuthRequest, res) => {
  const { printerId } = req.body as { printerId?: string };
  if (!printerId) {
    res.status(400).json({ error: 'printerId is required.' });
    return;
  }

  const [job, printer] = await Promise.all([
    PrintJob.findOne({ orderId: req.params.orderId, shopId: req.admin!.shopId }),
    PrinterDevice.findOne({ _id: printerId, shopId: req.admin!.shopId }),
  ]);

  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }
  if (!printer) {
    res.status(404).json({ error: 'Printer not found.' });
    return;
  }

  job.assignedPrinterId = printer._id as unknown as typeof job.assignedPrinterId;
  job.assignedPrinterName = printer.name;
  await job.save();

  await PrintEvent.create({
    shopId: job.shopId,
    jobId: job._id,
    orderId: job.orderId,
    actorType: 'admin',
    actorId: req.admin!.email,
    eventType: 'printer_assigned',
    message: `Assigned printer "${printer.name}".`,
  });

  emitEvent('job:updated', { orderId: job.orderId, assignedPrinterName: printer.name });
  res.json({ job });
});

// POST /api/admin/jobs/:orderId/queue
router.post('/jobs/:orderId/queue', async (req: AuthRequest, res) => {
  const job = await PrintJob.findOne({
    orderId: req.params.orderId,
    shopId: req.admin!.shopId,
  });
  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }

  // Critical safeguard: unpaid jobs must NEVER be printed
  if (job.paymentStatus !== 'verified') {
    res.status(400).json({ error: 'Unpaid jobs cannot be queued or printed.' });
    return;
  }

  if (!canTransitionJobStatus(job.status, 'queued')) {
    res.status(400).json({ error: `Cannot queue job from status "${job.status}".` });
    return;
  }

  if (!job.assignedPrinterId) {
    const defaultPrinter = await PrinterDevice.findOne({
      shopId: req.admin!.shopId,
      isDefault: true,
    });
    if (defaultPrinter) {
      job.assignedPrinterId = defaultPrinter._id as unknown as typeof job.assignedPrinterId;
      job.assignedPrinterName = defaultPrinter.name;
    }
  }

  job.status = 'queued';
  job.downloadToken = crypto.randomBytes(24).toString('hex');
  job.downloadTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await job.save();

  await PrintEvent.create({
    shopId: job.shopId,
    jobId: job._id,
    orderId: job.orderId,
    actorType: 'admin',
    actorId: req.admin!.email,
    eventType: 'job_queued',
    message: 'Job approved and queued for local Print Agent.',
  });

  emitEvent('job:updated', { orderId: job.orderId, status: job.status });
  res.json({ job });
});

// POST /api/admin/jobs/:orderId/cancel
router.post('/jobs/:orderId/cancel', async (req: AuthRequest, res) => {
  const job = await PrintJob.findOne({
    orderId: req.params.orderId,
    shopId: req.admin!.shopId,
  });
  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }

  if (!canTransitionJobStatus(job.status, 'cancelled')) {
    res.status(400).json({ error: `Cannot cancel job in status "${job.status}".` });
    return;
  }

  job.status = 'cancelled';
  await job.save();

  await PrintEvent.create({
    shopId: job.shopId,
    jobId: job._id,
    orderId: job.orderId,
    actorType: 'admin',
    actorId: req.admin!.email,
    eventType: 'job_cancelled',
    message: 'Job cancelled by admin.',
  });

  emitEvent('job:updated', { orderId: job.orderId, status: job.status });
  res.json({ job });
});

// POST /api/admin/jobs/:orderId/retry
router.post('/jobs/:orderId/retry', async (req: AuthRequest, res) => {
  const job = await PrintJob.findOne({
    orderId: req.params.orderId,
    shopId: req.admin!.shopId,
  });
  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }

  if (job.paymentStatus !== 'verified') {
    res.status(400).json({ error: 'Cannot retry an unpaid job.' });
    return;
  }

  if (job.status !== 'failed') {
    res.status(400).json({ error: 'Only failed jobs can be retried.' });
    return;
  }

  job.status = 'queued';
  job.failureReason = null;
  job.downloadToken = crypto.randomBytes(24).toString('hex');
  job.downloadTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await job.save();

  await PrintEvent.create({
    shopId: job.shopId,
    jobId: job._id,
    orderId: job.orderId,
    actorType: 'admin',
    actorId: req.admin!.email,
    eventType: 'job_retried',
    message: 'Failed job re-queued by admin.',
  });

  emitEvent('job:updated', { orderId: job.orderId, status: job.status });
  res.json({ job });
});

// GET /api/admin/printers
router.get('/printers', async (req: AuthRequest, res) => {
  const printers = await PrinterDevice.find({ shopId: req.admin!.shopId }).sort({
    isDefault: -1,
    name: 1,
  });
  res.json({ printers });
});

// POST /api/admin/printers/:id/default
router.post('/printers/:id/default', async (req: AuthRequest, res) => {
  const shopId = req.admin!.shopId;
  const printer = await PrinterDevice.findOne({ _id: req.params.id, shopId });
  if (!printer) {
    res.status(404).json({ error: 'Printer not found.' });
    return;
  }
  await PrinterDevice.updateMany({ shopId }, { $set: { isDefault: false } });
  printer.isDefault = true;
  await printer.save();
  emitEvent('printer:updated', { printerId: printer._id });
  res.json({ printer });
});

// POST /api/admin/printers/:id/test-page
router.post('/printers/:id/test-page', async (req: AuthRequest, res) => {
  const { confirmed } = req.body as { confirmed?: boolean };
  if (!confirmed) {
    res.status(400).json({ error: 'Explicit admin confirmation is required to send a test page.' });
    return;
  }
  const printer = await PrinterDevice.findOne({
    _id: req.params.id,
    shopId: req.admin!.shopId,
  });
  if (!printer) {
    res.status(404).json({ error: 'Printer not found.' });
    return;
  }

  await PrintEvent.create({
    shopId: printer.shopId,
    actorType: 'admin',
    actorId: req.admin!.email,
    eventType: 'printer_test_page',
    message: `Admin requested test page on "${printer.name}" (${printer.status}).`,
  });

  res.json({
    ok: true,
    message: `Test page request recorded for "${printer.name}".`,
  });
});

// GET /api/admin/shop
router.get('/shop', async (req: AuthRequest, res) => {
  const shop = await Shop.findById(req.admin!.shopId);
  res.json({ shop });
});

const pricingSchema = z.object({
  bwPerSideBdt: z.number().min(0.5).max(100),
  colorPerSideBdt: z.number().min(1).max(500),
});

// PATCH /api/admin/shop/pricing
router.patch('/shop/pricing', async (req: AuthRequest, res) => {
  const parsed = pricingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid pricing values.' });
    return;
  }

  const shop = await Shop.findByIdAndUpdate(
    req.admin!.shopId,
    { $set: { pricing: parsed.data } },
    { new: true }
  );
  res.json({ shop });
});

// GET /api/admin/qr
router.get('/qr', async (req: AuthRequest, res) => {
  const shop = await Shop.findById(req.admin!.shopId);
  const publicUrl = shop?.publicUrl || env.publicWebUrl;
  const qrDataUrl = await QRCode.toDataURL(publicUrl, {
    width: 400,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
  res.json({ publicUrl, qrDataUrl });
});

// GET /api/admin/transactions
router.get('/transactions', async (req: AuthRequest, res) => {
  const { from, to } = req.query;
  const filter: Record<string, unknown> = { shopId: req.admin!.shopId };

  if (typeof from === 'string' || typeof to === 'string') {
    const createdAt: Record<string, Date> = {};
    if (typeof from === 'string' && from) createdAt.$gte = new Date(from);
    if (typeof to === 'string' && to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      createdAt.$lte = end;
    }
    if (Object.keys(createdAt).length > 0) filter.createdAt = createdAt;
  }

  const transactions = await PaymentTransaction.find(filter).sort({ createdAt: -1 }).limit(300);
  res.json({ transactions });
});

// GET /api/admin/reports
router.get('/reports', async (req: AuthRequest, res) => {
  const shopId = req.admin!.shopId;
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(startOfDay);
  startOfWeek.setDate(startOfDay.getDate() - 7);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [daily, weekly, monthly, jobCounts] = await Promise.all([
    PaymentTransaction.aggregate([
      {
        $match: {
          shopId: new (require('mongoose').Types.ObjectId)(shopId),
          status: 'verified',
          createdAt: { $gte: startOfDay },
        },
      },
      { $group: { _id: null, total: { $sum: '$amountBdt' }, count: { $sum: 1 } } },
    ]),
    PaymentTransaction.aggregate([
      {
        $match: {
          shopId: new (require('mongoose').Types.ObjectId)(shopId),
          status: 'verified',
          createdAt: { $gte: startOfWeek },
        },
      },
      { $group: { _id: null, total: { $sum: '$amountBdt' }, count: { $sum: 1 } } },
    ]),
    PaymentTransaction.aggregate([
      {
        $match: {
          shopId: new (require('mongoose').Types.ObjectId)(shopId),
          status: 'verified',
          createdAt: { $gte: startOfMonth },
        },
      },
      { $group: { _id: null, total: { $sum: '$amountBdt' }, count: { $sum: 1 } } },
    ]),
    PrintJob.aggregate([
      { $match: { shopId: new (require('mongoose').Types.ObjectId)(shopId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  res.json({
    isDemoNote: 'All figures below represent verified DEMO payments, not real financial settlements.',
    dailyRevenueBdt: daily[0]?.total || 0,
    weeklyRevenueBdt: weekly[0]?.total || 0,
    monthlyRevenueBdt: monthly[0]?.total || 0,
    jobCountsByStatus: jobCounts,
  });
});

// GET /api/admin/reports/export.csv
router.get('/reports/export.csv', async (req: AuthRequest, res) => {
  const transactions = await PaymentTransaction.find({ shopId: req.admin!.shopId })
    .sort({ createdAt: -1 })
    .limit(1000);

  const header = 'TransactionRef,OrderID,AmountBDT,Provider,IsDemo,Status,CreatedAt\n';
  const rows = transactions
    .map(
      (t) =>
        `${t.transactionRef},${t.orderId},${t.amountBdt},${t.provider},${t.isDemo},${t.status},${t.createdAt.toISOString()}`
    )
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="demo-revenue-report.csv"');
  res.send(header + rows);
});

export default router;
