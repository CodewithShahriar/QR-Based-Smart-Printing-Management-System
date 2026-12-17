import crypto from 'crypto';
import { PaymentTransaction, IPaymentTransaction } from '../models/PaymentTransaction';
import { PrintJob, IPrintJob } from '../models/PrintJob';
import { PrintEvent } from '../models/PrintEvent';
import { canTransitionJobStatus } from '@qr-print/shared';
import { dispatchPaidJobs } from './printerScheduler';

export interface ProcessDemoPaymentInput {
  job: IPrintJob;
  scenario: 'success' | 'failure';
  idempotencyKey: string;
}

export interface ProcessDemoPaymentResult {
  transaction: IPaymentTransaction;
  job: IPrintJob;
  alreadyProcessed: boolean;
}

/**
 * Payment abstraction: DemoPaymentProvider simulates payment verification
 * server-side with idempotency protection.
 */
export async function processDemoPayment(
  input: ProcessDemoPaymentInput
): Promise<ProcessDemoPaymentResult> {
  const { job, scenario, idempotencyKey } = input;

  // Idempotency check: if this key was already processed, return existing result
  const existingTx = await PaymentTransaction.findOne({ idempotencyKey });
  if (existingTx) {
    const currentJob = (await PrintJob.findById(job._id)) || job;
    return {
      transaction: existingTx,
      job: currentJob,
      alreadyProcessed: true,
    };
  }

  // Prevent duplicate verified payment for an already-paid job
  if (job.paymentStatus === 'verified') {
    const verifiedTx = await PaymentTransaction.findOne({
      jobId: job._id,
      status: 'verified',
    });
    if (verifiedTx) {
      return {
        transaction: verifiedTx,
        job,
        alreadyProcessed: true,
      };
    }
  }

  const transactionRef = `DEMO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  if (scenario === 'success') {
    const tx = await PaymentTransaction.create({
      shopId: job.shopId,
      jobId: job._id,
      orderId: job.orderId,
      amountBdt: job.priceBreakdown.totalAmountBdt,
      provider: 'demo_simulator',
      isDemo: true,
      status: 'verified',
      idempotencyKey,
      scenario: 'success',
      transactionRef,
    });

    if (canTransitionJobStatus(job.status, 'paid')) {
      job.status = 'paid';
    }
    job.paymentStatus = 'verified';
    await job.save();
    try {
      await dispatchPaidJobs(String(job.shopId));
    } catch (error) {
      console.error('Could not dispatch paid print job:', error);
    }
    const dispatchedJob = (await PrintJob.findById(job._id)) || job;

    await PrintEvent.create({
      shopId: job.shopId,
      jobId: job._id,
      orderId: job.orderId,
      actorType: 'customer',
      eventType: 'payment_verified',
      message: `Demo payment verified (${tx.transactionRef}) for BDT ${tx.amountBdt}.`,
      metadata: { isDemo: true, amountBdt: tx.amountBdt },
    });

    return { transaction: tx, job: dispatchedJob, alreadyProcessed: false };
  } else {
    const tx = await PaymentTransaction.create({
      shopId: job.shopId,
      jobId: job._id,
      orderId: job.orderId,
      amountBdt: job.priceBreakdown.totalAmountBdt,
      provider: 'demo_simulator',
      isDemo: true,
      status: 'failed',
      idempotencyKey,
      scenario: 'failure',
      transactionRef,
      failureReason: 'Simulated payment failure selected in demo.',
    });

    job.paymentStatus = 'failed';
    if (canTransitionJobStatus(job.status, 'failed')) {
      job.status = 'failed';
    }
    job.failureReason = 'Demo payment failed.';
    await job.save();

    await PrintEvent.create({
      shopId: job.shopId,
      jobId: job._id,
      orderId: job.orderId,
      actorType: 'customer',
      eventType: 'payment_failed',
      message: `Demo payment failed (${tx.transactionRef}). Job will not enter print queue.`,
      metadata: { isDemo: true },
    });

    return { transaction: tx, job, alreadyProcessed: false };
  }
}
