import mongoose, { Document, Schema } from 'mongoose';

export interface ICustomer extends Document {
  customerId: string;
  name: string;
  phone: string;
  whatsappNumber: string;
  email?: string;
  address: string;
  gstin?: string;
  openingBalancePaise: number;
  currentBalancePaise: number;
  creditLimitPaise: number;
  notes?: string;
  whatsappConsent: boolean;
  whatsappOptOut: boolean;
  consentUpdatedAt?: Date;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    customerId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    whatsappNumber: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    address: { type: String, default: '', trim: true },
    gstin: { type: String, trim: true, uppercase: true },
    openingBalancePaise: { type: Number, default: 0 },
    currentBalancePaise: { type: Number, default: 0 },
    creditLimitPaise: { type: Number, default: 0 },
    notes: { type: String, default: '', trim: true },
    whatsappConsent: { type: Boolean, default: true },
    whatsappOptOut: { type: Boolean, default: false },
    consentUpdatedAt: { type: Date },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

CustomerSchema.index({ customerId: 1 });
CustomerSchema.index({ name: 'text', phone: 'text', customerId: 'text' });
CustomerSchema.index({ phone: 1 });

export const Customer = mongoose.models.Customer || mongoose.model<ICustomer>('Customer', CustomerSchema);
