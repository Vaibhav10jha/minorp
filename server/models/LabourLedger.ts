import mongoose, { Document, Schema } from 'mongoose';

export type LabourLedgerEntryType = 'work_earned' | 'payout' | 'adjustment';

export interface ILabourLedger extends Document {
  entryId: string;
  labourerId: mongoose.Types.ObjectId;
  labourerCode: string;
  labourerName: string;
  entryType: LabourLedgerEntryType;
  saleId?: mongoose.Types.ObjectId;
  invoiceNumber?: string;
  customerName?: string;
  siteName?: string;
  itemsSummary?: string;
  earnedPaise: number;
  paidPaise: number;
  balanceAfterPaise: number;
  paymentMethod?: string;
  upiReference?: string;
  expenseId?: string;
  description: string;
  entryDate: Date;
  recordedBy?: mongoose.Types.ObjectId;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const LabourLedgerSchema = new Schema<ILabourLedger>(
  {
    entryId: { type: String, required: true, unique: true, trim: true },
    labourerId: { type: Schema.Types.ObjectId, ref: 'Labourer', required: true },
    labourerCode: { type: String, required: true },
    labourerName: { type: String, required: true },
    entryType: {
      type: String,
      enum: ['work_earned', 'payout', 'adjustment'],
      required: true,
    },
    saleId: { type: Schema.Types.ObjectId, ref: 'Sale' },
    invoiceNumber: { type: String },
    customerName: { type: String },
    siteName: { type: String },
    itemsSummary: { type: String },
    earnedPaise: { type: Number, default: 0, min: 0 },
    paidPaise: { type: Number, default: 0, min: 0 },
    balanceAfterPaise: { type: Number, required: true },
    paymentMethod: { type: String },
    upiReference: { type: String },
    expenseId: { type: String },
    description: { type: String, required: true },
    entryDate: { type: Date, default: Date.now },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    recordedByName: { type: String, default: 'System' },
  },
  { timestamps: true }
);

LabourLedgerSchema.index({ labourerId: 1, entryDate: -1, createdAt: -1 });
LabourLedgerSchema.index({ entryType: 1, entryDate: -1 });
LabourLedgerSchema.index({ saleId: 1 });

export const LabourLedger =
  mongoose.models.LabourLedger || mongoose.model<ILabourLedger>('LabourLedger', LabourLedgerSchema);
