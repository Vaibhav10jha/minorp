import mongoose, { Document, Schema } from 'mongoose';

export interface IProduct extends Document {
  productId: string;
  name: string;
  category: string;
  categoryId?: mongoose.Types.ObjectId;
  description?: string;
  unit: string;
  purchasePricePaise: number;
  sellingPricePaise: number;
  taxPercent: number;
  currentStock: number;
  minStockThreshold: number;
  labourRatePaise: number;
  supplierId?: mongoose.Types.ObjectId;
  supplierName?: string;
  totalSoldQty: number;
  lastSoldAt?: Date;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    productId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category' },
    description: { type: String, default: '', trim: true },
    unit: { type: String, required: true, default: 'Bags', trim: true },
    purchasePricePaise: { type: Number, required: true, min: 0 },
    sellingPricePaise: { type: Number, required: true, min: 0 },
    taxPercent: { type: Number, default: 18, min: 0, max: 100 },
    currentStock: { type: Number, required: true, default: 0 },
    minStockThreshold: { type: Number, default: 10, min: 0 },
    labourRatePaise: { type: Number, default: 0, min: 0 },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
    supplierName: { type: String, trim: true },
    totalSoldQty: { type: Number, default: 0 },
    lastSoldAt: { type: Date },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ProductSchema.index({ productId: 1 });
ProductSchema.index({ category: 1 });
ProductSchema.index({ currentStock: 1, minStockThreshold: 1 });

export const Product = mongoose.models.Product || mongoose.model<IProduct>('Product', ProductSchema);
