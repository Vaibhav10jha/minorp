import { Request, Response, NextFunction } from 'express';
import { differenceInCalendarDays } from 'date-fns';
import { z } from 'zod';
import { Sale } from '../models/Sale';
import { Customer } from '../models/Customer';
import { WhatsAppReminder } from '../models/WhatsAppReminder';
import { WhatsAppWebhookEvent } from '../models/WhatsAppWebhookEvent';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk } from '../utils/apiResponse';
import {
  getWhatsAppConfig,
  verifyMetaWebhookSignature,
} from '../services/whatsappService';
import {
  dispatchReminderForSale,
  runAutomatedReminderCycle,
  syncOverdueInvoices,
} from '../services/reminderService';

export async function getOverdueAndReminders(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    await syncOverdueInvoices();
    const cfg = await getWhatsAppConfig();
    const now = new Date();

    const [creditInvoices, reminders, webhookEvents] = await Promise.all([
      Sale.find({
        status: 'completed',
        remainingAmountPaise: { $gt: 0 },
      })
        .sort({ dueDate: 1, invoiceDate: -1 })
        .lean(),
      WhatsAppReminder.find().sort({ createdAt: -1 }).limit(100).lean(),
      WhatsAppWebhookEvent.find().sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    const customers = await Customer.find({
      _id: { $in: creditInvoices.map((s) => s.customerId) },
    }).lean();
    const customerMap = new Map(customers.map((c) => [String(c._id), c]));

    const enrichedInvoices = creditInvoices.map((inv) => {
      const cust = customerMap.get(String(inv.customerId));
      const latestReminder = reminders.find((r) => String(r.saleId) === String(inv._id));
      const dueDate = inv.dueDate ? new Date(inv.dueDate) : null;
      const overdueDays = dueDate ? Math.max(0, differenceInCalendarDays(now, dueDate)) : 0;
      const isOverdue = Boolean(dueDate && dueDate.getTime() < now.getTime());

      return {
        ...inv,
        isOverdue,
        overdueDays,
        whatsappConsent: cust?.whatsappConsent ?? true,
        whatsappOptOut: cust?.whatsappOptOut ?? false,
        lastReminderDate: latestReminder?.createdAt || null,
        lastDeliveryStatus: latestReminder?.deliveryStatus || null,
        lastFailureReason: latestReminder?.failureReason || null,
        lastReminderId: latestReminder?._id || null,
      };
    });

    sendOk(res, {
      whatsappStatus: {
        configured: cfg.configured,
        enabled: cfg.enabled,
        autoRemindersEnabled: cfg.autoRemindersEnabled,
        templateName: cfg.templateName,
        phoneNumberId: cfg.phoneNumberId ? `***${cfg.phoneNumberId.slice(-4)}` : '',
        firstReminderDaysAfterDue: cfg.firstReminderDaysAfterDue,
        secondReminderDaysAfterFirst: cfg.secondReminderDaysAfterFirst,
        thirdReminderDaysAfterSecond: cfg.thirdReminderDaysAfterSecond,
      },
      invoices: enrichedInvoices,
      reminders,
      webhookEvents,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendManualReminder(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { saleId } = z.object({ saleId: z.string().min(1) }).parse(req.body);
    const result = await dispatchReminderForSale({
      saleId,
      stage: 'manual',
      isManual: true,
    });

    sendOk(
      res,
      result,
      result.configured
        ? result.reminder.deliveryStatus === 'sent'
          ? 'WhatsApp payment reminder dispatched via Meta Cloud API.'
          : `WhatsApp delivery failed: ${result.reminder.failureReason}`
        : 'Meta WhatsApp Cloud API credentials are not configured. Attempt logged with warning.'
    );
  } catch (err: any) {
    next(new AppError(err.message || 'Unable to send reminder', 400));
  }
}

export async function triggerReminderScheduler(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const summary = await runAutomatedReminderCycle();
    sendOk(res, summary, 'Reminder scheduler cycle executed');
  } catch (err) {
    next(err);
  }
}

export async function verifyWebhook(req: Request, res: Response) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const cfg = await getWhatsAppConfig();
  if (mode === 'subscribe' && cfg.verifyToken && token === cfg.verifyToken) {
    res.status(200).send(String(challenge || ''));
    return;
  }

  res.status(403).send('Forbidden: Invalid webhook verify token');
}

export async function receiveWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const cfg = await getWhatsAppConfig();
    const signature = req.headers['x-hub-signature-256'] as string | undefined;
    const rawBody = (req as any).rawBody as Buffer | undefined;

    const signatureVerified = cfg.appSecret
      ? verifyMetaWebhookSignature(rawBody, signature, cfg.appSecret)
      : false;

    if (cfg.appSecret && !signatureVerified) {
      res.status(401).json({ success: false, message: 'Invalid Meta webhook signature' });
      return;
    }

    const body = req.body as any;
    const entries = Array.isArray(body?.entry) ? body.entry : [];

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const statuses = Array.isArray(change?.value?.statuses) ? change.value.statuses : [];
        for (const st of statuses) {
          const messageId = st.id;
          const status = st.status; // sent | delivered | read | failed
          const failureReason = st.errors?.[0]?.message || st.errors?.[0]?.title;
          const ts = st.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date();

          const reminder = messageId
            ? await WhatsAppReminder.findOne({ messageId })
            : null;

          if (reminder) {
            if (status === 'sent' || status === 'delivered' || status === 'read' || status === 'failed') {
              reminder.deliveryStatus = status;
            }
            if (status === 'delivered') reminder.deliveredAt = ts;
            if (status === 'read') reminder.readAt = ts;
            if (status === 'failed') reminder.failureReason = failureReason || 'Delivery failed by Meta';
            await reminder.save();
          }

          await WhatsAppWebhookEvent.create({
            messageId,
            whatsappNumber: st.recipient_id,
            customerId: reminder?.customerId,
            invoiceId: reminder?.saleId,
            deliveryStatus: status || 'unknown',
            failureReason,
            eventTimestamp: ts,
            rawPayload: st,
            signatureVerified,
          });
        }
      }
    }

    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
}
