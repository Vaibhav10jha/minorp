import mongoose, { Document, Schema } from 'mongoose';

export interface ISettings extends Document {
  shopName: string;
  tagline: string;
  logoUrl?: string;
  address: string;
  contactNumber: string;
  email: string;
  gstin: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  currency: string;
  defaultTaxPercent: number;
  allowNegativeStock: boolean;
  paymentMethods: string[];
  lowStockDefaultThreshold: number;
  whatsapp: {
    enabled: boolean;
    phoneNumberId: string;
    businessAccountId: string;
    appId: string;
    accessToken?: string;
    appSecret?: string;
    verifyToken?: string;
    templateName: string;
    templateLanguage: string;
    autoRemindersEnabled: boolean;
    firstReminderDaysAfterDue: number;
    secondReminderDaysAfterFirst: number;
    thirdReminderDaysAfterSecond: number;
  };
  updatedAt: Date;
}

const SettingsSchema = new Schema<ISettings>(
  {
    shopName: { type: String, default: 'MaterialX Building Supplies', trim: true },
    tagline: { type: String, default: 'Steel · Cement · Bricks · Aggregates · Hardware', trim: true },
    logoUrl: { type: String, default: '' },
    address: { type: String, default: 'Plot 14, Industrial Estate, Ring Road, Pune - 411026' },
    contactNumber: { type: String, default: '+91 98230 11223' },
    email: { type: String, default: 'billing@materialx.in' },
    gstin: { type: String, default: '27AABCM1234F1Z5' },
    invoicePrefix: { type: String, default: 'MX-INV' },
    nextInvoiceNumber: { type: Number, default: 1001 },
    currency: { type: String, default: 'INR' },
    defaultTaxPercent: { type: Number, default: 18 },
    allowNegativeStock: { type: Boolean, default: false },
    paymentMethods: {
      type: [String],
      default: ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Credit'],
    },
    lowStockDefaultThreshold: { type: Number, default: 15 },
    whatsapp: {
      enabled: { type: Boolean, default: false },
      phoneNumberId: { type: String, default: '' },
      businessAccountId: { type: String, default: '' },
      appId: { type: String, default: '' },
      accessToken: { type: String, default: '', select: false },
      appSecret: { type: String, default: '', select: false },
      verifyToken: { type: String, default: '' },
      templateName: { type: String, default: 'payment_reminder_udhaar' },
      templateLanguage: { type: String, default: 'en' },
      autoRemindersEnabled: { type: Boolean, default: false },
      firstReminderDaysAfterDue: { type: Number, default: 1 },
      secondReminderDaysAfterFirst: { type: Number, default: 3 },
      thirdReminderDaysAfterSecond: { type: Number, default: 7 },
    },
  },
  { timestamps: true }
);

export const Settings = mongoose.models.Settings || mongoose.model<ISettings>('Settings', SettingsSchema);
