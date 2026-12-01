import { differenceInCalendarDays, addMinutes } from 'date-fns';
import { Sale } from '../models/Sale';
import { Customer } from '../models/Customer';
import { WhatsAppReminder, ReminderStage } from '../models/WhatsAppReminder';
import { Notification } from '../models/Notification';
import { getWhatsAppConfig, sendPaymentReminderTemplate } from './whatsappService';

export async function syncOverdueInvoices(): Promise<{ updatedCount: number; overdueCount: number }> {
  const now = new Date();
  const candidates = await Sale.find({
    status: 'completed',
    remainingAmountPaise: { $gt: 0 },
    dueDate: { $exists: true, $ne: null },
  });

  let updatedCount = 0;
  let overdueCount = 0;

  for (const sale of candidates) {
    if (!sale.dueDate) continue;
    const isPastDue = new Date(sale.dueDate).getTime() < now.getTime();
    if (isPastDue && sale.paymentStatus !== 'Overdue') {
      sale.paymentStatus = 'Overdue';
      await sale.save();
      updatedCount += 1;

      await Notification.create({
        type: 'overdue_payment',
        title: `Invoice Overdue: ${sale.invoiceNumber}`,
        message: `${sale.customerName} has ₹${(sale.remainingAmountPaise / 100).toFixed(2)} overdue since ${new Date(sale.dueDate).toLocaleDateString('en-IN')}.`,
        referenceId: sale.invoiceNumber,
        link: '/overdue',
      });
    }
    if (sale.paymentStatus === 'Overdue') {
      overdueCount += 1;
    }
  }

  return { updatedCount, overdueCount };
}

export async function dispatchReminderForSale(params: {
  saleId: string;
  stage: ReminderStage;
  isManual?: boolean;
}) {
  const sale = await Sale.findById(params.saleId);
  if (!sale) {
    throw new Error('Invoice not found');
  }
  if (sale.status !== 'completed' || sale.remainingAmountPaise <= 0) {
    throw new Error('Fully paid or returned invoices cannot receive payment reminders.');
  }

  const customer = await Customer.findById(sale.customerId);
  if (!customer) {
    throw new Error('Customer record not found');
  }

  if (!customer.whatsappConsent || customer.whatsappOptOut) {
    throw new Error(
      `Customer ${customer.name} has opted out or has not granted WhatsApp reminder consent.`
    );
  }

  const dueDate = sale.dueDate || sale.invoiceDate;
  const overdueDays = Math.max(0, differenceInCalendarDays(new Date(), new Date(dueDate)));
  const scheduledKey = params.isManual ? undefined : `${sale._id}:${params.stage}`;

  if (scheduledKey) {
    const existing = await WhatsAppReminder.findOne({ scheduledKey });
    if (existing) {
      return { skipped: true, reason: 'Already scheduled/sent for this stage', reminder: existing };
    }
  }

  const result = await sendPaymentReminderTemplate({
    toPhone: customer.whatsappNumber || sale.customerWhatsapp,
    customerName: customer.name,
    invoiceNumber: sale.invoiceNumber,
    invoiceAmountPaise: sale.grandTotalPaise,
    paidAmountPaise: sale.paidAmountPaise,
    remainingAmountPaise: sale.remainingAmountPaise,
    dueDate,
    overdueDays,
  });

  const reminder = await WhatsAppReminder.create({
    customerId: customer._id,
    customerCode: customer.customerId,
    customerName: customer.name,
    saleId: sale._id,
    invoiceNumber: sale.invoiceNumber,
    whatsappNumber: customer.whatsappNumber || sale.customerWhatsapp,
    stage: params.stage,
    scheduledKey,
    templateName: result.templateName,
    invoiceAmountPaise: sale.grandTotalPaise,
    paidAmountPaise: sale.paidAmountPaise,
    remainingAmountPaise: sale.remainingAmountPaise,
    overdueDays,
    messageId: result.messageId,
    deliveryStatus: result.success ? 'sent' : 'failed',
    failureReason: result.success ? undefined : result.error,
    retryCount: result.success ? 0 : 1,
    nextRetryAt: result.success || !result.configured ? undefined : addMinutes(new Date(), 30),
    sentAt: result.success ? new Date() : undefined,
  });

  if (result.success) {
    await Notification.create({
      type: 'whatsapp_sent',
      title: `WhatsApp Reminder Sent: ${sale.invoiceNumber}`,
      message: `Payment reminder sent to ${customer.name} (${reminder.whatsappNumber}) for ₹${(sale.remainingAmountPaise / 100).toFixed(2)}.`,
      referenceId: sale.invoiceNumber,
      link: '/overdue',
    });
  } else {
    await Notification.create({
      type: 'whatsapp_failed',
      title: `WhatsApp Reminder Failed: ${sale.invoiceNumber}`,
      message: `${customer.name}: ${result.error}`,
      referenceId: sale.invoiceNumber,
      link: '/overdue',
    });
  }

  return { skipped: false, configured: result.configured, reminder };
}

export async function runAutomatedReminderCycle() {
  const syncResult = await syncOverdueInvoices();
  const cfg = await getWhatsAppConfig();

  const summary = {
    ...syncResult,
    autoRemindersEnabled: cfg.autoRemindersEnabled,
    configured: cfg.configured,
    dispatched: 0,
    retried: 0,
    failed: 0,
    skipped: 0,
  };

  if (!cfg.autoRemindersEnabled) {
    return summary;
  }

  const now = new Date();
  const overdueSales = await Sale.find({
    status: 'completed',
    remainingAmountPaise: { $gt: 0 },
    paymentStatus: 'Overdue',
    dueDate: { $exists: true, $ne: null },
  });

  const d1 = cfg.firstReminderDaysAfterDue;
  const d2 = d1 + cfg.secondReminderDaysAfterFirst;
  const d3 = d2 + cfg.thirdReminderDaysAfterSecond;

  for (const sale of overdueSales) {
    if (!sale.dueDate) continue;
    const overdueDays = differenceInCalendarDays(now, new Date(sale.dueDate));
    let targetStage: ReminderStage | null = null;
    if (overdueDays >= d3) targetStage = 'third';
    else if (overdueDays >= d2) targetStage = 'second';
    else if (overdueDays >= d1) targetStage = 'first';

    if (!targetStage) continue;

    try {
      const res = await dispatchReminderForSale({
        saleId: String(sale._id),
        stage: targetStage,
        isManual: false,
      });
      if (res.skipped) {
        summary.skipped += 1;
      } else if (res.reminder.deliveryStatus === 'sent') {
        summary.dispatched += 1;
      } else {
        summary.failed += 1;
      }
    } catch {
      summary.skipped += 1;
    }
  }

  // Safe retry for transient failures (max 3 attempts) when credentials are configured
  if (cfg.configured) {
    const failedQueue = await WhatsAppReminder.find({
      deliveryStatus: 'failed',
      retryCount: { $lt: 3 },
      nextRetryAt: { $lte: now },
    }).limit(25);

    for (const rem of failedQueue) {
      const sale = await Sale.findById(rem.saleId);
      if (!sale || sale.status !== 'completed' || sale.remainingAmountPaise <= 0) {
        rem.nextRetryAt = undefined;
        await rem.save();
        continue;
      }

      const retryRes = await sendPaymentReminderTemplate({
        toPhone: rem.whatsappNumber,
        customerName: rem.customerName,
        invoiceNumber: rem.invoiceNumber,
        invoiceAmountPaise: sale.grandTotalPaise,
        paidAmountPaise: sale.paidAmountPaise,
        remainingAmountPaise: sale.remainingAmountPaise,
        dueDate: sale.dueDate || sale.invoiceDate,
        overdueDays: Math.max(0, differenceInCalendarDays(now, new Date(sale.dueDate || sale.invoiceDate))),
      });

      rem.retryCount += 1;
      if (retryRes.success) {
        rem.deliveryStatus = 'sent';
        rem.messageId = retryRes.messageId;
        rem.failureReason = undefined;
        rem.nextRetryAt = undefined;
        rem.sentAt = new Date();
        summary.retried += 1;
      } else {
        rem.failureReason = retryRes.error;
        rem.nextRetryAt = rem.retryCount < 3 ? addMinutes(now, 60 * rem.retryCount) : undefined;
      }
      await rem.save();
    }
  }

  return summary;
}
