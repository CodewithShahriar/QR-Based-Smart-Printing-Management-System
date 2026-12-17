import { Types } from 'mongoose';
import { PrintJob } from '../models/PrintJob';
import { PrinterDevice } from '../models/PrinterDevice';
import { PrintEvent } from '../models/PrintEvent';
import { emitEvent } from './socketService';

const activePrinterQueues = new Map<string, Promise<void>>();

export function runDemoPrintQueue(printerId: Types.ObjectId | string): Promise<void> {
  const key = String(printerId);
  const previous = activePrinterQueues.get(key) || Promise.resolve();
  const current = previous.then(() => processDemoQueue(key), () => processDemoQueue(key))
    .catch((error) => console.error(`Demo printer queue failed for ${key}:`, error));
  activePrinterQueues.set(key, current);
  void current.then(() => {
    if (activePrinterQueues.get(key) === current) activePrinterQueues.delete(key);
  });
  return current;
}

async function processDemoQueue(printerId: string): Promise<void> {
  while (true) {
    const printer = await PrinterDevice.findOne({ _id: printerId, agentId: 'demo-simulator', status: 'online' });
    if (!printer) return;

    const job = await PrintJob.findOne({
      assignedPrinterId: printer._id,
      status: 'queued',
      paymentStatus: 'verified',
    }).sort({ createdAt: 1 });
    if (!job) return;

    job.status = 'printing';
    job.printProgressPercent = 4;
    await job.save();
    await PrintEvent.create({
      shopId: job.shopId,
      jobId: job._id,
      orderId: job.orderId,
      actorType: 'system',
      eventType: 'demo_print_started',
      message: `Simulated printing started on ${printer.name}.`,
      metadata: { printerId: printer._id, isDemo: true },
    });
    emitJobUpdate(job.orderId, job.status, job.assignedPrinterName, job.printProgressPercent);

    const durationMs = Math.min(18_000, Math.max(8_000, job.priceBreakdown.printedSides * 800));
    const startedAt = Date.now();
    while (Date.now() - startedAt < durationMs) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const currentJob = await PrintJob.findById(job._id);
      if (!currentJob || currentJob.status !== 'printing') break;

      const fraction = Math.min(0.96, (Date.now() - startedAt) / durationMs);
      currentJob.printProgressPercent = Math.max(4, Math.floor(4 + fraction * 92));
      await currentJob.save();
      emitJobUpdate(currentJob.orderId, currentJob.status, currentJob.assignedPrinterName, currentJob.printProgressPercent);
    }

    const finalJob = await PrintJob.findById(job._id);
    if (!finalJob || finalJob.status !== 'printing') continue;
    finalJob.status = 'completed';
    finalJob.printProgressPercent = 100;
    finalJob.completedAt = new Date();
    await finalJob.save();
    await PrintEvent.create({
      shopId: finalJob.shopId,
      jobId: finalJob._id,
      orderId: finalJob.orderId,
      actorType: 'system',
      eventType: 'demo_print_completed',
      message: `Simulated print completed on ${printer.name}.`,
      metadata: { printerId: printer._id, isDemo: true, printedPages: finalJob.priceBreakdown.printedSides },
    });
    emitJobUpdate(finalJob.orderId, finalJob.status, finalJob.assignedPrinterName, finalJob.printProgressPercent);
  }
}

function emitJobUpdate(orderId: string, status: string, assignedPrinterName?: string | null, printProgressPercent = 0) {
  emitEvent('job:updated', { orderId, status, assignedPrinterName, printProgressPercent });
}
