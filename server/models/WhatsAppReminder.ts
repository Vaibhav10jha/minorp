import mongoose, { Document, Schema } from 'mongoose';

export type WhatsAppDeliveryStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
export type ReminderStage = 'first' | 'second' | 'third' | 'manual';

export interface IWhatsAppReminder extends Document {
  customerId: mongoose.Types.ObjectId;
  customerCode: string;
  customerName: string;
  saleId: mongoose.Types.ObjectId;
  invoiceNumber: string;
  whatsappNumber: string;
  stage: ReminderStage;
  scheduledKey?: string;
  templateName: string;
  invoiceAmountPaise: number;
  paidAmountPaise: number;
  remainingAmountPaise: number;
  overdueDays: number;
  messageId?: string;
  deliveryStatus: WhatsAppDeliveryStatus;
  failureReason?: string;
  retryCount: number;
  nextRetryAt?: Date;
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppReminderSchema = new Schema<IWhatsAppReminder>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerCode: { type: String, required: true },
    customerName: { type: String, required: true },
    saleId: { type: Schema.Types.ObjectId, ref: 'Sale', required: true },
    invoiceNumber: { type: String, required: true },
    whatsappNumber: { type: String, required: true },
    stage: { type: String, enum: ['first', 'second', 'third', 'manual'], required: true },
    scheduledKey: { type: String, unique: true, sparse: true },
    templateName: { type: String, required: true },
    invoiceAmountPaise: { type: Number, required: true },
    paidAmountPaise: { type: Number, required: true },
    remainingAmountPaise: { type: Number, required: true },
    overdueDays: { type: Number, default: 0 },
    messageId: { type: String },
    deliveryStatus: {
      type: String,
      enum: ['pending', 'sent', 'delivered', 'read', 'failed'],
      default: 'pending',
    },
    failureReason: { type: String },
    retryCount: { type: Number, default: 0 },
    nextRetryAt: { type: Date },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    readAt: { type: Date },
  },
  { timestamps: true }
);

WhatsAppReminderSchema.index({ saleId: 1, createdAt: -1 });
WhatsAppReminderSchema.index({ messageId: 1 });
WhatsAppReminderSchema.index({ deliveryStatus: 1, nextRetryAt: 1 });

export const WhatsAppReminder =
  mongoose.models.WhatsAppReminder || mongoose.model<IWhatsAppReminder>('WhatsAppReminder', WhatsAppReminderSchema);
