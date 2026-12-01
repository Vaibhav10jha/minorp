import mongoose, { Document, Schema } from 'mongoose';

export interface ISupplier extends Document {
  supplierId: string;
  name: string;
  phone: string;
  email?: string;
  address: string;
  gstin?: string;
  openingBalancePaise: number;
  currentBalancePaise: number;
  notes?: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SupplierSchema = new Schema<ISupplier>(
  {
    supplierId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    address: { type: String, default: '', trim: true },
    gstin: { type: String, trim: true, uppercase: true },
    openingBalancePaise: { type: Number, default: 0 },
    currentBalancePaise: { type: Number, default: 0 },
    notes: { type: String, default: '', trim: true },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

SupplierSchema.index({ supplierId: 1 });
SupplierSchema.index({ phone: 1 });

export const Supplier = mongoose.models.Supplier || mongoose.model<ISupplier>('Supplier', SupplierSchema);
