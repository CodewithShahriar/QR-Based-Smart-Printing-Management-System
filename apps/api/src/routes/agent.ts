import { Router } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { canTransitionJobStatus } from '@qr-print/shared';
import { requirePrintAgent, AuthRequest } from '../middleware/auth';
import { Shop } from '../models/Shop';
import { PrinterDevice } from '../models/PrinterDevice';
import { PrintJob } from '../models/PrintJob';
import { PrintEvent } from '../models/PrintEvent';
import { env } from '../config/env';
import { emitEvent } from '../services/socketService';
import { dispatchPaidJobs } from '../services/printerScheduler';

const router = Router();
router.use(requirePrintAgent);

const heartbeatSchema = z.object({
  printers: z.array(
    z.object({
      name: z.string().min(1),
      systemName: z.string().min(1),
      status: z.enum(['online', 'offline', 'unknown', 'error']),
      supportsDuplex: z.boolean().default(false),
      supportsColor: z.boolean().default(true),
      isSimulated: z.boolean().default(false),
      lastError: z.string().nullable().optional(),
    })
  ),
});

// POST /api/agent/heartbeat
router.post('/heartbeat', async (req: AuthRequest, res) => {
  const parsed = heartbeatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid heartbeat payload.' });
    return;
  }

  const shop = await Shop.findOne();
  if (!shop) {
    res.status(500).json({ error: 'Shop not initialized.' });
    return;
  }

  const agentId = req.agentId!;
  const now = new Date();

  for (const p of parsed.data.printers) {
    await PrinterDevice.findOneAndUpdate(
      { shopId: shop._id, agentId, systemName: p.systemName },
      {
        $set: {
          name: p.name,
          model: p.name,
          printerNumber: `PRN-${crypto.createHash('sha1').update(`${agentId}:${p.systemName}`).digest('hex').slice(0, 4).toUpperCase()}`,
          status: p.status,
          supportsDuplex: p.supportsDuplex,
          supportsColor: p.supportsColor,
          isSimulated: p.isSimulated,
          lastSeenAt: now,
          lastError: p.lastError || null,
        },
      },
      { upsert: true, new: true }
    );
  }

  await PrinterDevice.updateMany(
    { shopId: shop._id, agentId, systemName: { $nin: parsed.data.printers.map((p) => p.systemName) } },
    { $set: { status: 'offline' } }
  );

  emitEvent('printer:updated', { agentId, printerCount: parsed.data.printers.length });
  await dispatchPaidJobs(String(shop._id));

  emitEvent('agent:status', {
    agentId,
    lastSeenAt: now.toISOString(),
    printerCount: parsed.data.printers.length,
  });

  res.json({ ok: true, serverTime: now.toISOString() });
});

// GET /api/agent/jobs/next
router.get('/jobs/next', async (_req: AuthRequest, res) => {
  const job = await PrintJob.findOne({
    status: 'queued',
    paymentStatus: 'verified',
  }).sort({ createdAt: 1 });

  if (!job) {
    res.json({ job: null });
    return;
  }

  res.json({
    job: {
      orderId: job.orderId,
      originalFilename: job.originalFilename,
      selectedPagesRange: job.selectedPagesRange,
      selectedPagesList: job.selectedPagesList,
      copies: job.copies,
      colorMode: job.colorMode,
      duplexMode: job.duplexMode,
      assignedPrinterName: job.assignedPrinterName,
      downloadToken: job.downloadToken,
    },
  });
});

// GET /api/agent/jobs/:orderId/download?token=...
router.get('/jobs/:orderId/download', async (req: AuthRequest, res) => {
  const token = req.query.token;
  const job = await PrintJob.findOne({ orderId: req.params.orderId });

  if (!job || job.paymentStatus !== 'verified') {
    res.status(403).json({ error: 'Job is not authorized for printing.' });
    return;
  }

  if (
    typeof token !== 'string' ||
    !job.downloadToken ||
    token !== job.downloadToken ||
    !job.downloadTokenExpiresAt ||
    job.downloadTokenExpiresAt < new Date()
  ) {
    res.status(403).json({ error: 'Invalid or expired download token.' });
    return;
  }

  const filePath = path.join(env.uploadDir, job.storedFilename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'PDF file not found on server.' });
    return;
  }

  res.setHeader('Content-Type', 'application/pdf');
  fs.createReadStream(filePath).pipe(res);
});

const statusUpdateSchema = z.object({
  status: z.enum(['printing', 'sent_to_printer', 'completed', 'failed']),
  message: z.string().max(500).optional(),
  failureReason: z.string().max(500).optional(),
});

// POST /api/agent/jobs/:orderId/status
router.post('/jobs/:orderId/status', async (req: AuthRequest, res) => {
  const parsed = statusUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update payload.' });
    return;
  }

  const job = await PrintJob.findOne({ orderId: req.params.orderId });
  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }

  if (!canTransitionJobStatus(job.status, parsed.data.status)) {
    res.status(400).json({
      error: `Illegal status transition from "${job.status}" to "${parsed.data.status}".`,
    });
    return;
  }

  job.status = parsed.data.status;
  if (parsed.data.status === 'printing') {
    job.printProgressPercent = Math.max(job.printProgressPercent || 0, 5);
  }
  if (parsed.data.status === 'sent_to_printer') {
    job.sentToPrinterAt = new Date();
    job.printProgressPercent = 95;
  }
  if (parsed.data.status === 'completed') {
    job.completedAt = new Date();
    job.printProgressPercent = 100;
  }
  if (parsed.data.status === 'failed') {
    job.failureReason = parsed.data.failureReason || 'Print agent reported an error.';
  }

  await job.save();

  await PrintEvent.create({
    shopId: job.shopId,
    jobId: job._id,
    orderId: job.orderId,
    actorType: 'agent',
    actorId: req.agentId,
    eventType: `agent_${parsed.data.status}`,
    message:
      parsed.data.message || `Print Agent updated status to "${parsed.data.status}".`,
  });

  emitEvent('job:updated', {
    orderId: job.orderId,
    status: job.status,
    failureReason: job.failureReason,
    assignedPrinterName: job.assignedPrinterName,
    assignedPrinterNumber: job.assignedPrinterNumber,
    printProgressPercent: job.printProgressPercent,
  });

  res.json({ ok: true, status: job.status });
});

export default router;
