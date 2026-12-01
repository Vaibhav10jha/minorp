import mongoose, { Document, Schema } from 'mongoose';

export interface ISupplierLedger extends Document {
  supplierId: mongoose.Types.ObjectId;
  supplierCode: string;
  supplierName: string;
  entryDate: Date;
  entryType: 'opening_balance' | 'purchase' | 'payment' | 'adjustment' | 'purchase_return';
  referenceId?: string;
  description: string;
  debitPaise: number;
  creditPaise: number;
  balanceAfterPaise: number;
  paymentMethod?: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SupplierLedgerSchema = new Schema<ISupplierLedger>(
  {
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    supplierCode: { type: String, required: true },
    supplierName: { type: String, required: true },
    entryDate: { type: Date, default: Date.now },
    entryType: {
      type: String,
      enum: ['opening_balance', 'purchase', 'payment', 'adjustment', 'purchase_return'],
      required: true,
    },
    referenceId: { type: String },
    description: { type: String, required: true },
    debitPaise: { type: Number, default: 0, min: 0 },
    creditPaise: { type: Number, default: 0, min: 0 },
    balanceAfterPaise: { type: Number, required: true },
    paymentMethod: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

SupplierLedgerSchema.index({ supplierId: 1, entryDate: 1, createdAt: 1 });

export const SupplierLedger =
  mongoose.models.SupplierLedger || mongoose.model<ISupplierLedger>('SupplierLedger', SupplierLedgerSchema);
