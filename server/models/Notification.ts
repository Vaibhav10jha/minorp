import mongoose, { Document, Schema } from 'mongoose';

export type NotificationType =
  | 'overdue_payment'
  | 'upcoming_deadline'
  | 'low_inventory'
  | 'new_sale'
  | 'new_purchase'
  | 'pending_delivery'
  | 'whatsapp_failed'
  | 'whatsapp_sent';

export interface INotification extends Document {
  type: NotificationType;
  title: string;
  message: string;
  referenceId?: string;
  link?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    type: {
      type: String,
      enum: [
        'overdue_payment',
        'upcoming_deadline',
        'low_inventory',
        'new_sale',
        'new_purchase',
        'pending_delivery',
        'whatsapp_failed',
        'whatsapp_sent',
      ],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    referenceId: { type: String },
    link: { type: String },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
  },
  { timestamps: true }
);

NotificationSchema.index({ isRead: 1, createdAt: -1 });

export const Notification =
  mongoose.models.Notification || mongoose.model<INotification>('Notification', NotificationSchema);
