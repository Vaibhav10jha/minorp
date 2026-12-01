import mongoose, { Document, Schema } from 'mongoose';

export type LedgerEntryType =
  | 'opening_balance'
  | 'credit_sale'
  | 'cash_payment'
  | 'upi_payment'
  | 'payment'
  | 'adjustment'
  | 'sale_return';

export interface ICustomerLedger extends Document {
  customerId: mongoose.Types.ObjectId;
  customerCode: string;
  customerName: string;
  siteId?: mongoose.Types.ObjectId;
  siteName?: string;
  entryDate: Date;
  entryType: LedgerEntryType;
  referenceId?: string;
  description: string;
  debitPaise: number;
  creditPaise: number;
  balanceAfterPaise: number;
  paymentMethod?: string;
  upiReference?: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerLedgerSchema = new Schema<ICustomerLedger>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerCode: { type: String, required: true },
    customerName: { type: String, required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'ConstructionSite' },
    siteName: { type: String },
    entryDate: { type: Date, default: Date.now },
    entryType: {
      type: String,
      enum: ['opening_balance', 'credit_sale', 'cash_payment', 'upi_payment', 'payment', 'adjustment', 'sale_return'],
      required: true,
    },
    referenceId: { type: String },
    description: { type: String, required: true },
    debitPaise: { type: Number, default: 0, min: 0 },
    creditPaise: { type: Number, default: 0, min: 0 },
    balanceAfterPaise: { type: Number, required: true },
    paymentMethod: { type: String },
    upiReference: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

CustomerLedgerSchema.index({ customerId: 1, entryDate: 1, createdAt: 1 });

export const CustomerLedger =
  mongoose.models.CustomerLedger || mongoose.model<ICustomerLedger>('CustomerLedger', CustomerLedgerSchema);
