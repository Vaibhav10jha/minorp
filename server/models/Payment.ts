import mongoose, { Document, Schema } from 'mongoose';

export interface IPayment extends Document {
  transactionId: string;
  partyType: 'customer' | 'supplier';
  customerId?: mongoose.Types.ObjectId;
  supplierId?: mongoose.Types.ObjectId;
  partyCode: string;
  partyName: string;
  saleId?: mongoose.Types.ObjectId;
  invoiceNumber?: string;
  purchaseId?: mongoose.Types.ObjectId;
  purchaseCode?: string;
  siteId?: mongoose.Types.ObjectId;
  siteName?: string;
  amountPaise: number;
  paymentMethod: string;
  upiReference?: string;
  paymentDate: Date;
  notes?: string;
  idempotencyKey?: string;
  recordedBy: mongoose.Types.ObjectId;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    transactionId: { type: String, required: true, unique: true, trim: true },
    partyType: { type: String, enum: ['customer', 'supplier'], required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
    partyCode: { type: String, required: true },
    partyName: { type: String, required: true },
    saleId: { type: Schema.Types.ObjectId, ref: 'Sale' },
    invoiceNumber: { type: String },
    purchaseId: { type: Schema.Types.ObjectId, ref: 'Purchase' },
    purchaseCode: { type: String },
    siteId: { type: Schema.Types.ObjectId, ref: 'ConstructionSite' },
    siteName: { type: String },
    amountPaise: { type: Number, required: true, min: 1 },
    paymentMethod: { type: String, required: true },
    upiReference: { type: String, trim: true },
    paymentDate: { type: Date, default: Date.now },
    notes: { type: String, default: '' },
    idempotencyKey: { type: String, unique: true, sparse: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recordedByName: { type: String, required: true },
  },
  { timestamps: true }
);

PaymentSchema.index({ transactionId: 1 });
PaymentSchema.index({ customerId: 1, paymentDate: -1 });
PaymentSchema.index({ supplierId: 1, paymentDate: -1 });
PaymentSchema.index({ paymentDate: -1 });

export const Payment = mongoose.models.Payment || mongoose.model<IPayment>('Payment', PaymentSchema);
