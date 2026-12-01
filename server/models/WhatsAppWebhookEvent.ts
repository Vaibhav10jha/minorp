import mongoose, { Document, Schema } from 'mongoose';

export interface IWhatsAppWebhookEvent extends Document {
  messageId?: string;
  whatsappNumber?: string;
  customerId?: mongoose.Types.ObjectId;
  invoiceId?: mongoose.Types.ObjectId;
  deliveryStatus: string;
  failureReason?: string;
  eventTimestamp: Date;
  rawPayload: Record<string, unknown>;
  signatureVerified: boolean;
  createdAt: Date;
}

const WhatsAppWebhookEventSchema = new Schema<IWhatsAppWebhookEvent>(
  {
    messageId: { type: String, index: true },
    whatsappNumber: { type: String },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Sale' },
    deliveryStatus: { type: String, required: true },
    failureReason: { type: String },
    eventTimestamp: { type: Date, default: Date.now },
    rawPayload: { type: Schema.Types.Mixed, required: true },
    signatureVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const WhatsAppWebhookEvent =
  mongoose.models.WhatsAppWebhookEvent ||
  mongoose.model<IWhatsAppWebhookEvent>('WhatsAppWebhookEvent', WhatsAppWebhookEventSchema);
