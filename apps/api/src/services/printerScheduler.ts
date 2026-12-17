import crypto from 'crypto';
import { PrintJob } from '../models/PrintJob';
import { PrinterDevice } from '../models/PrinterDevice';
import { PrintEvent } from '../models/PrintEvent';
import { env } from '../config/env';
import { emitEvent } from './socketService';
import { runDemoPrintQueue } from './demoPrintSimulator';

type PrinterLoad = {
  _id: string;
  activePages: number;
  completedPages: number;
  completedJobs: number;
};

let dispatchQueue: Promise<void> = Promise.resolve();

/** Assign verified paid jobs to the online printer with the lightest active workload. */
export function dispatchPaidJobs(shopId: string): Promise<void> {
  const run = dispatchQueue.then(() => dispatchForShop(shopId), () => dispatchForShop(shopId));
  dispatchQueue = run.catch(() => {});
  return run;
}

export async function rerouteQueuedJobs(shopId: string, printerId: string): Promise<void> {
  const queuedJobs = await PrintJob.find({
    shopId,
    assignedPrinterId: printerId,
    status: 'queued',
    paymentStatus: 'verified',
  });
  for (const job of queuedJobs) {
    job.status = 'paid';
    job.assignedPrinterId = null;
    job.assignedPrinterName = null;
    job.assignedPrinterNumber = null;
    job.downloadToken = null;
    job.downloadTokenExpiresAt = null;
    job.printProgressPercent = 0;
    await job.save();
    emitEvent('job:updated', { orderId: job.orderId, status: job.status, printProgressPercent: 0 });
  }
  await dispatchPaidJobs(shopId);
}

async function dispatchForShop(shopId: string): Promise<void> {
  const pendingJobs = await PrintJob.find({ shopId, status: 'paid', paymentStatus: 'verified' })
    .sort({ createdAt: 1 });

  for (const job of pendingJobs) {
    const onlineSince = new Date(Date.now() - 20_000);
    const printers = await PrinterDevice.find({
      shopId,
      status: 'online',
      $or: [{ agentId: 'demo-simulator' }, { lastSeenAt: { $gte: onlineSince } }],
    });
    const physicalPrinters = printers.filter((printer) => printer.agentId !== 'demo-simulator');
    const eligiblePrinters = physicalPrinters.length > 0 ? physicalPrinters : printers;
    if (eligiblePrinters.length === 0) continue;

    const currentAssignment = eligiblePrinters.find((printer) =>
      job.assignedPrinterId && printer._id.equals(job.assignedPrinterId)
    );
    const chosenPrinter = currentAssignment || await chooseLeastLoadedPrinter(shopId, eligiblePrinters.map((printer) => String(printer._id)));
    if (!chosenPrinter) continue;

    job.assignedPrinterId = chosenPrinter._id;
    job.assignedPrinterName = chosenPrinter.name;
    job.assignedPrinterNumber = chosenPrinter.printerNumber || `PRN-${String(chosenPrinter._id).slice(-4).toUpperCase()}`;
    job.status = 'queued';
    job.printProgressPercent = 0;
    job.downloadToken = crypto.randomBytes(24).toString('hex');
    job.downloadTokenExpiresAt = new Date(Date.now() + Math.max(1, env.fileRetentionHours) * 60 * 60 * 1000);
    await job.save();

    await PrintEvent.create({
      shopId: job.shopId,
      jobId: job._id,
      orderId: job.orderId,
      actorType: 'system',
      eventType: 'auto_printer_assigned',
      message: `Automatically queued on ${chosenPrinter.name}.`,
      metadata: { printerId: chosenPrinter._id, isSimulated: chosenPrinter.isSimulated },
    });

    emitEvent('job:updated', {
      orderId: job.orderId,
      status: job.status,
      assignedPrinterName: job.assignedPrinterName,
      assignedPrinterNumber: job.assignedPrinterNumber,
      printProgressPercent: job.printProgressPercent,
    });
    if (chosenPrinter.agentId === 'demo-simulator') {
      void runDemoPrintQueue(chosenPrinter._id);
    }
  }
}

async function chooseLeastLoadedPrinter(shopId: string, printerIds: string[]) {
  const objectIds = printerIds.map((id) => new (require('mongoose').Types.ObjectId)(id));
  const loads = await PrintJob.aggregate<PrinterLoad>([
    {
      $match: {
        shopId: new (require('mongoose').Types.ObjectId)(shopId),
        assignedPrinterId: { $in: objectIds },
        paymentStatus: 'verified',
        isTestJob: { $ne: true },
        status: { $in: ['queued', 'printing', 'sent_to_printer', 'completed'] },
      },
    },
    {
      $group: {
        _id: '$assignedPrinterId',
        activePages: { $sum: { $cond: [{ $in: ['$status', ['queued', 'printing']] }, '$priceBreakdown.printedSides', 0] } },
        completedPages: { $sum: { $cond: [{ $in: ['$status', ['sent_to_printer', 'completed']] }, '$priceBreakdown.printedSides', 0] } },
        completedJobs: { $sum: { $cond: [{ $in: ['$status', ['sent_to_printer', 'completed']] }, 1, 0] } },
      },
    },
  ]);

  const loadByPrinter = new Map(loads.map((load) => [String(load._id), load]));
  const candidates = await PrinterDevice.find({
    _id: { $in: objectIds },
    shopId,
    status: 'online',
    $or: [
      { agentId: 'demo-simulator' },
      { lastSeenAt: { $gte: new Date(Date.now() - 20_000) } },
    ],
  });
  candidates.sort((a, b) => {
    const loadA = loadByPrinter.get(String(a._id));
    const loadB = loadByPrinter.get(String(b._id));
    const activeDiff = (loadA?.activePages || 0) - (loadB?.activePages || 0);
    if (activeDiff !== 0) return activeDiff;
    const completedDiff = (loadA?.completedPages || 0) - (loadB?.completedPages || 0);
    if (completedDiff !== 0) return completedDiff;
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return String(a._id).localeCompare(String(b._id));
  });
  return candidates[0] || null;
}
