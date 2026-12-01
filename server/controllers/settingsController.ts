import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Settings } from '../models/Settings';
import { AuditLog } from '../models/AuditLog';
import { AuthenticatedRequest } from '../middleware/auth';
import { sendOk } from '../utils/apiResponse';
import { ensureDefaultSettings } from '../services/seedService';
import { recordAudit } from '../utils/audit';
import { env } from '../config/env';

function sanitizeSettingsResponse(doc: any) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  const hasDbToken = Boolean(obj.whatsapp?.accessToken);
  const hasEnvToken = Boolean(env.WHATSAPP_ACCESS_TOKEN);
  const hasDbSecret = Boolean(obj.whatsapp?.appSecret);
  const hasEnvSecret = Boolean(env.WHATSAPP_APP_SECRET);

  const effectivePhoneId = env.WHATSAPP_PHONE_NUMBER_ID || obj.whatsapp?.phoneNumberId || '';

  return {
    ...obj,
    whatsapp: {
      enabled: obj.whatsapp?.enabled || false,
      phoneNumberId: effectivePhoneId,
      businessAccountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID || obj.whatsapp?.businessAccountId || '',
      appId: env.WHATSAPP_APP_ID || obj.whatsapp?.appId || '',
      verifyToken: env.WHATSAPP_VERIFY_TOKEN || obj.whatsapp?.verifyToken || '',
      templateName: obj.whatsapp?.templateName || env.WHATSAPP_TEMPLATE_NAME,
      templateLanguage: obj.whatsapp?.templateLanguage || env.WHATSAPP_TEMPLATE_LANGUAGE,
      autoRemindersEnabled: obj.whatsapp?.autoRemindersEnabled || false,
      firstReminderDaysAfterDue: obj.whatsapp?.firstReminderDaysAfterDue ?? 1,
      secondReminderDaysAfterFirst: obj.whatsapp?.secondReminderDaysAfterFirst ?? 3,
      thirdReminderDaysAfterSecond: obj.whatsapp?.thirdReminderDaysAfterSecond ?? 7,
      hasAccessToken: hasDbToken || hasEnvToken,
      hasAppSecret: hasDbSecret || hasEnvSecret,
      configured: Boolean((hasDbToken || hasEnvToken) && effectivePhoneId),
    },
  };
}

export async function getSettings(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    await ensureDefaultSettings();
    const doc = await Settings.findOne().select('+whatsapp.accessToken +whatsapp.appSecret');
    sendOk(res, sanitizeSettingsResponse(doc));
  } catch (err) {
    next(err);
  }
}

const updateSettingsSchema = z.object({
  shopName: z.string().min(2).max(120).optional(),
  tagline: z.string().max(200).optional(),
  logoUrl: z.string().max(400).optional(),
  address: z.string().max(300).optional(),
  contactNumber: z.string().max(30).optional(),
  email: z.string().email().optional().or(z.literal('')),
  gstin: z.string().max(25).optional(),
  invoicePrefix: z.string().min(1).max(20).optional(),
  nextInvoiceNumber: z.number().int().min(1).optional(),
  defaultTaxPercent: z.number().min(0).max(100).optional(),
  allowNegativeStock: z.boolean().optional(),
  lowStockDefaultThreshold: z.number().min(0).optional(),
  paymentMethods: z.array(z.string().min(1)).optional(),
  whatsapp: z
    .object({
      enabled: z.boolean().optional(),
      phoneNumberId: z.string().max(80).optional(),
      businessAccountId: z.string().max(80).optional(),
      appId: z.string().max(80).optional(),
      accessToken: z.string().max(500).optional(),
      appSecret: z.string().max(200).optional(),
      verifyToken: z.string().max(200).optional(),
      templateName: z.string().max(120).optional(),
      templateLanguage: z.string().max(20).optional(),
      autoRemindersEnabled: z.boolean().optional(),
      firstReminderDaysAfterDue: z.number().int().min(0).max(90).optional(),
      secondReminderDaysAfterFirst: z.number().int().min(1).max(90).optional(),
      thirdReminderDaysAfterSecond: z.number().int().min(1).max(90).optional(),
    })
    .optional(),
});

export async function updateSettings(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = updateSettingsSchema.parse(req.body);
    await ensureDefaultSettings();
    const doc = await Settings.findOne().select('+whatsapp.accessToken +whatsapp.appSecret');
    if (!doc) return;

    if (input.shopName !== undefined) doc.shopName = input.shopName.trim();
    if (input.tagline !== undefined) doc.tagline = input.tagline.trim();
    if (input.logoUrl !== undefined) doc.logoUrl = input.logoUrl.trim();
    if (input.address !== undefined) doc.address = input.address.trim();
    if (input.contactNumber !== undefined) doc.contactNumber = input.contactNumber.trim();
    if (input.email !== undefined) doc.email = input.email.trim();
    if (input.gstin !== undefined) doc.gstin = input.gstin.trim().toUpperCase();
    if (input.invoicePrefix !== undefined) doc.invoicePrefix = input.invoicePrefix.trim();
    if (input.nextInvoiceNumber !== undefined) doc.nextInvoiceNumber = input.nextInvoiceNumber;
    if (input.defaultTaxPercent !== undefined) doc.defaultTaxPercent = input.defaultTaxPercent;
    if (input.allowNegativeStock !== undefined) doc.allowNegativeStock = input.allowNegativeStock;
    if (input.lowStockDefaultThreshold !== undefined) doc.lowStockDefaultThreshold = input.lowStockDefaultThreshold;
    if (input.paymentMethods !== undefined) doc.paymentMethods = input.paymentMethods;

    if (input.whatsapp) {
      const wa = input.whatsapp;
      if (wa.enabled !== undefined) doc.whatsapp.enabled = wa.enabled;
      if (wa.phoneNumberId !== undefined) doc.whatsapp.phoneNumberId = wa.phoneNumberId.trim();
      if (wa.businessAccountId !== undefined) doc.whatsapp.businessAccountId = wa.businessAccountId.trim();
      if (wa.appId !== undefined) doc.whatsapp.appId = wa.appId.trim();
      if (wa.accessToken && wa.accessToken.trim()) doc.whatsapp.accessToken = wa.accessToken.trim();
      if (wa.appSecret && wa.appSecret.trim()) doc.whatsapp.appSecret = wa.appSecret.trim();
      if (wa.verifyToken !== undefined) doc.whatsapp.verifyToken = wa.verifyToken.trim();
      if (wa.templateName !== undefined) doc.whatsapp.templateName = wa.templateName.trim();
      if (wa.templateLanguage !== undefined) doc.whatsapp.templateLanguage = wa.templateLanguage.trim();
      if (wa.autoRemindersEnabled !== undefined) doc.whatsapp.autoRemindersEnabled = wa.autoRemindersEnabled;
      if (wa.firstReminderDaysAfterDue !== undefined) doc.whatsapp.firstReminderDaysAfterDue = wa.firstReminderDaysAfterDue;
      if (wa.secondReminderDaysAfterFirst !== undefined) doc.whatsapp.secondReminderDaysAfterFirst = wa.secondReminderDaysAfterFirst;
      if (wa.thirdReminderDaysAfterSecond !== undefined) doc.whatsapp.thirdReminderDaysAfterSecond = wa.thirdReminderDaysAfterSecond;
    }

    await doc.save();

    await recordAudit({
      req,
      action: 'UPDATE_SETTINGS',
      resource: 'Settings',
      resourceId: String(doc._id),
    });

    sendOk(res, sanitizeSettingsResponse(doc), 'Settings saved');
  } catch (err) {
    next(err);
  }
}

export async function getAuditLogs(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
    sendOk(res, logs);
  } catch (err) {
    next(err);
  }
}
