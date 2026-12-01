import mongoose, { Document, Schema } from 'mongoose';

export interface IConstructionSite extends Document {
  siteId: string;
  siteName: string;
  customerId: mongoose.Types.ObjectId;
  customerCode: string;
  customerName: string;
  address: string;
  contactPerson: string;
  phone: string;
  notes?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ConstructionSiteSchema = new Schema<IConstructionSite>(
  {
    siteId: { type: String, required: true, unique: true, trim: true },
    siteName: { type: String, required: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerCode: { type: String, required: true },
    customerName: { type: String, required: true },
    address: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

ConstructionSiteSchema.index({ customerId: 1 });

export const ConstructionSite =
  mongoose.models.ConstructionSite ||
  mongoose.model<IConstructionSite>('ConstructionSite', ConstructionSiteSchema);
