import mongoose, { Document, Schema } from 'mongoose';

export interface IPurchaseItem {
  productId: mongoose.Types.ObjectId;
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  purchasePricePaise: number;
  discountPercent: number;
  discountPaise: number;
  taxPercent: number;
  taxPaise: number;
  lineTotalPaise: number;
}

export interface IPurchase extends Document {
  purchaseId: string;
  supplierInvoiceNumber?: string;
  supplierId: mongoose.Types.ObjectId;
  supplierCode: string;
  supplierName: string;
  purchaseDate: Date;
  items: IPurchaseItem[];
  subtotalPaise: number;
  discountTotalPaise: number;
  taxTotalPaise: number;
  grandTotalPaise: number;
  paidAmountPaise: number;
  remainingAmountPaise: number;
  paymentStatus: 'Paid' | 'Partially Paid' | 'Unpaid';
  paymentMethod: string;
  notes?: string;
  status: 'completed' | 'returned';
  returnedAt?: Date;
  createdBy: mongoose.Types.ObjectId;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseItemSchema = new Schema<IPurchaseItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productCode: { type: String, required: true },
    productName: { type: String, required: true },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    purchasePricePaise: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0 },
    discountPaise: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    taxPaise: { type: Number, default: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const PurchaseSchema = new Schema<IPurchase>(
  {
    purchaseId: { type: String, required: true, unique: true, trim: true },
    supplierInvoiceNumber: { type: String, trim: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    supplierCode: { type: String, required: true },
    supplierName: { type: String, required: true },
    purchaseDate: { type: Date, default: Date.now },
    items: { type: [PurchaseItemSchema], required: true },
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountTotalPaise: { type: Number, default: 0 },
    taxTotalPaise: { type: Number, default: 0 },
    grandTotalPaise: { type: Number, required: true, min: 0 },
    paidAmountPaise: { type: Number, default: 0, min: 0 },
    remainingAmountPaise: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Partially Paid', 'Unpaid'],
      default: 'Paid',
    },
    paymentMethod: { type: String, default: 'Bank Transfer' },
    notes: { type: String, default: '' },
    status: { type: String, enum: ['completed', 'returned'], default: 'completed' },
    returnedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true },
  },
  { timestamps: true }
);

PurchaseSchema.index({ purchaseId: 1 });
PurchaseSchema.index({ supplierId: 1, purchaseDate: -1 });

export const Purchase = mongoose.models.Purchase || mongoose.model<IPurchase>('Purchase', PurchaseSchema);
