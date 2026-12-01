import mongoose, { Document, Schema } from 'mongoose';

export type PaymentStatus = 'Paid' | 'Partially Paid' | 'Unpaid' | 'Overdue';

export interface ISaleItem {
  productId: mongoose.Types.ObjectId;
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPricePaise: number;
  purchasePricePaise: number;
  discountPercent: number;
  discountPaise: number;
  taxPercent: number;
  taxPaise: number;
  labourRatePaise: number;
  labourChargePaise: number;
  labourOverridden: boolean;
  lineTotalPaise: number;
}

export interface ILabourAssignment {
  labourerId: mongoose.Types.ObjectId;
  labourerCode: string;
  labourerName: string;
  wagePaise: number;
  notes?: string;
}

export interface ISale extends Document {
  invoiceNumber: string;
  customerId: mongoose.Types.ObjectId;
  customerCode: string;
  customerName: string;
  customerPhone: string;
  customerWhatsapp: string;
  siteId?: mongoose.Types.ObjectId;
  siteName?: string;
  invoiceDate: Date;
  dueDate?: Date;
  items: ISaleItem[];
  subtotalPaise: number;
  discountTotalPaise: number;
  taxTotalPaise: number;
  labourTotalPaise: number;
  labourAssignments: ILabourAssignment[];
  labourWageTotalPaise: number;
  grandTotalPaise: number;
  paidAmountPaise: number;
  remainingAmountPaise: number;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  isCreditSale: boolean;
  notes?: string;
  status: 'completed' | 'returned';
  returnedAt?: Date;
  returnReason?: string;
  createdBy: mongoose.Types.ObjectId;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const SaleItemSchema = new Schema<ISaleItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productCode: { type: String, required: true },
    productName: { type: String, required: true },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    purchasePricePaise: { type: Number, default: 0 },
    discountPercent: { type: Number, default: 0 },
    discountPaise: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    taxPaise: { type: Number, default: 0 },
    labourRatePaise: { type: Number, default: 0 },
    labourChargePaise: { type: Number, default: 0 },
    labourOverridden: { type: Boolean, default: false },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const LabourAssignmentSchema = new Schema<ILabourAssignment>(
  {
    labourerId: { type: Schema.Types.ObjectId, ref: 'Labourer', required: true },
    labourerCode: { type: String, required: true },
    labourerName: { type: String, required: true },
    wagePaise: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '' },
  },
  { _id: false }
);

const SaleSchema = new Schema<ISale>(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerCode: { type: String, required: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    customerWhatsapp: { type: String, required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'ConstructionSite' },
    siteName: { type: String },
    invoiceDate: { type: Date, default: Date.now },
    dueDate: { type: Date },
    items: { type: [SaleItemSchema], required: true },
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountTotalPaise: { type: Number, default: 0 },
    taxTotalPaise: { type: Number, default: 0 },
    labourTotalPaise: { type: Number, default: 0 },
    labourAssignments: { type: [LabourAssignmentSchema], default: [] },
    labourWageTotalPaise: { type: Number, default: 0 },
    grandTotalPaise: { type: Number, required: true, min: 0 },
    paidAmountPaise: { type: Number, default: 0, min: 0 },
    remainingAmountPaise: { type: Number, default: 0, min: 0 },
    paymentMethod: { type: String, default: 'Cash' },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Partially Paid', 'Unpaid', 'Overdue'],
      default: 'Paid',
    },
    isCreditSale: { type: Boolean, default: false },
    notes: { type: String, default: '' },
    status: { type: String, enum: ['completed', 'returned'], default: 'completed' },
    returnedAt: { type: Date },
    returnReason: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true },
  },
  { timestamps: true }
);

SaleSchema.index({ invoiceNumber: 1 });
SaleSchema.index({ customerId: 1, invoiceDate: -1 });
SaleSchema.index({ paymentStatus: 1, dueDate: 1 });
SaleSchema.index({ invoiceDate: -1 });

export const Sale = mongoose.models.Sale || mongoose.model<ISale>('Sale', SaleSchema);
