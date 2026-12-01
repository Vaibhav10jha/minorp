import crypto from 'crypto';
import axios from 'axios';
import { format } from 'date-fns';
import { env } from '../config/env';
import { Settings } from '../models/Settings';
import { fromPaise } from '../utils/money';

export interface ResolvedWhatsAppConfig {
  configured: boolean;
  enabled: boolean;
  phoneNumberId: string;
  businessAccountId: string;
  appId: string;
  accessToken: string;
  appSecret: string;
  verifyToken: string;
  templateName: string;
  templateLanguage: string;
  shopName: string;
  shopContactNumber: string;
  autoRemindersEnabled: boolean;
  firstReminderDaysAfterDue: number;
  secondReminderDaysAfterFirst: number;
  thirdReminderDaysAfterSecond: number;
}

export async function getWhatsAppConfig(): Promise<ResolvedWhatsAppConfig> {
  const settings = await Settings.findOne().select('+whatsapp.accessToken +whatsapp.appSecret');
  const wa = settings?.whatsapp;

  const accessToken = env.WHATSAPP_ACCESS_TOKEN || wa?.accessToken || '';
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID || wa?.phoneNumberId || '';
  const businessAccountId = env.WHATSAPP_BUSINESS_ACCOUNT_ID || wa?.businessAccountId || '';
  const appId = env.WHATSAPP_APP_ID || wa?.appId || '';
  const appSecret = env.WHATSAPP_APP_SECRET || wa?.appSecret || '';
  const verifyToken = env.WHATSAPP_VERIFY_TOKEN || wa?.verifyToken || '';
  const templateName = wa?.templateName || env.WHATSAPP_TEMPLATE_NAME || 'payment_reminder_udhaar';
  const templateLanguage = wa?.templateLanguage || env.WHATSAPP_TEMPLATE_LANGUAGE || 'en';

  const configured = Boolean(accessToken && phoneNumberId);

  return {
    configured,
    enabled: Boolean(wa?.enabled || configured),
    phoneNumberId,
    businessAccountId,
    appId,
    accessToken,
    appSecret,
    verifyToken,
    templateName,
    templateLanguage,
    shopName: settings?.shopName || 'MaterialX Building Supplies',
    shopContactNumber: settings?.contactNumber || '',
    autoRemindersEnabled: Boolean(wa?.autoRemindersEnabled),
    firstReminderDaysAfterDue: wa?.firstReminderDaysAfterDue ?? 1,
    secondReminderDaysAfterFirst: wa?.secondReminderDaysAfterFirst ?? 3,
    thirdReminderDaysAfterSecond: wa?.thirdReminderDaysAfterSecond ?? 7,
  };
}

export function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function verifyMetaWebhookSignature(
  rawBody: Buffer | string | undefined,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!appSecret || !signatureHeader || !rawBody) {
    return false;
  }
  const expected =
    'sha256=' +
    crypto
      .createHmac('sha256', appSecret)
      .update(rawBody)
      .digest('hex');

  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function sendPaymentReminderTemplate(params: {
  toPhone: string;
  customerName: string;
  invoiceNumber: string;
  invoiceAmountPaise: number;
  paidAmountPaise: number;
  remainingAmountPaise: number;
  dueDate: Date;
  overdueDays: number;
}): Promise<{
  success: boolean;
  configured: boolean;
  messageId?: string;
  error?: string;
  templateName: string;
}> {
  const cfg = await getWhatsAppConfig();

  if (!cfg.configured) {
    return {
      success: false,
      configured: false,
      templateName: cfg.templateName,
      error:
        'Meta WhatsApp Business Cloud API credentials (Access Token and Phone Number ID) are not configured.',
    };
  }

  const recipient = normalizeWhatsAppPhone(params.toPhone);
  if (!recipient || recipient.length < 10) {
    return {
      success: false,
      configured: true,
      templateName: cfg.templateName,
      error: `Invalid recipient WhatsApp number: ${params.toPhone}`,
    };
  }

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: recipient,
    type: 'template',
    template: {
      name: cfg.templateName,
      language: { code: cfg.templateLanguage || 'en' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.customerName },
            { type: 'text', text: cfg.shopName },
            { type: 'text', text: params.invoiceNumber },
            { type: 'text', text: fromPaise(params.invoiceAmountPaise).toFixed(2) },
            { type: 'text', text: fromPaise(params.paidAmountPaise).toFixed(2) },
            { type: 'text', text: fromPaise(params.remainingAmountPaise).toFixed(2) },
            { type: 'text', text: format(new Date(params.dueDate), 'dd MMM yyyy') },
            { type: 'text', text: String(Math.max(0, params.overdueDays)) },
            { type: 'text', text: cfg.shopContactNumber || 'Shop Counter' },
          ],
        },
      ],
    },
  };

  try {
    const response = await axios.post(
      `https://graph.facebook.com/v21.0/${cfg.phoneNumberId}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );

    const messageId = response.data?.messages?.[0]?.id;
    return {
      success: true,
      configured: true,
      messageId,
      templateName: cfg.templateName,
    };
  } catch (err: any) {
    const metaErr =
      err?.response?.data?.error?.message ||
      err?.message ||
      'Failed to reach Meta WhatsApp Cloud API';
    return {
      success: false,
      configured: true,
      templateName: cfg.templateName,
      error: metaErr,
    };
  }
}
