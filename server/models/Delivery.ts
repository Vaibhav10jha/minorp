import mongoose, { Document, Schema } from 'mongoose';

export type DeliveryStatus =
  | 'Pending'
  | 'Preparing'
  | 'Dispatched'
  | 'Partially Delivered'
  | 'Delivered'
  | 'Cancelled';

export interface IDeliveryItem {
  productId: mongoose.Types.ObjectId;
  productCode: string;
  productName: string;
  unit: string;
  orderedQty: number;
  deliveredQty: number;
  pendingQty: number;
}

export interface IDeliveryEvent {
  date: Date;
  status: DeliveryStatus;
  itemsDelivered: { productName: string; quantity: number; unit: string }[];
  vehicleNumber?: string;
  driverName?: string;
  notes?: string;
}

export interface IDelivery extends Document {
  deliveryId: string;
  challanNumber: string;
  customerId: mongoose.Types.ObjectId;
  customerCode: string;
  customerName: string;
  customerPhone: string;
  saleId?: mongoose.Types.ObjectId;
  invoiceNumber?: string;
  siteId?: mongoose.Types.ObjectId;
  siteName?: string;
  deliveryAddress: string;
  vehicleNumber?: string;
  driverName?: string;
  driverPhone?: string;
  dispatchDate?: Date;
  status: DeliveryStatus;
  items: IDeliveryItem[];
  history: IDeliveryEvent[];
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DeliveryItemSchema = new Schema<IDeliveryItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productCode: { type: String, required: true },
    productName: { type: String, required: true },
    unit: { type: String, required: true },
    orderedQty: { type: Number, required: true, min: 0.001 },
    deliveredQty: { type: Number, default: 0, min: 0 },
    pendingQty: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const DeliverySchema = new Schema<IDelivery>(
  {
    deliveryId: { type: String, required: true, unique: true, trim: true },
    challanNumber: { type: String, required: true, unique: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerCode: { type: String, required: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    saleId: { type: Schema.Types.ObjectId, ref: 'Sale' },
    invoiceNumber: { type: String },
    siteId: { type: Schema.Types.ObjectId, ref: 'ConstructionSite' },
    siteName: { type: String },
    deliveryAddress: { type: String, required: true, trim: true },
    vehicleNumber: { type: String, default: '', trim: true },
    driverName: { type: String, default: '', trim: true },
    driverPhone: { type: String, default: '', trim: true },
    dispatchDate: { type: Date },
    status: {
      type: String,
      enum: ['Pending', 'Preparing', 'Dispatched', 'Partially Delivered', 'Delivered', 'Cancelled'],
      default: 'Pending',
    },
    items: { type: [DeliveryItemSchema], required: true },
    history: [
      {
        date: { type: Date, default: Date.now },
        status: { type: String },
        itemsDelivered: [{ productName: String, quantity: Number, unit: String }],
        vehicleNumber: String,
        driverName: String,
        notes: String,
      },
    ],
    notes: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

DeliverySchema.index({ status: 1, createdAt: -1 });
DeliverySchema.index({ customerId: 1 });

export const Delivery = mongoose.models.Delivery || mongoose.model<IDelivery>('Delivery', DeliverySchema);
