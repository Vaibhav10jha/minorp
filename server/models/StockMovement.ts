import mongoose, { Document, Schema } from 'mongoose';

export interface IStockMovement extends Document {
  productId: mongoose.Types.ObjectId;
  productCode: string;
  productName: string;
  unit: string;
  movementType: 'purchase' | 'sale' | 'sale_return' | 'purchase_return' | 'adjustment';
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  performedBy?: mongoose.Types.ObjectId;
  performedByName?: string;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productCode: { type: String, required: true },
    productName: { type: String, required: true },
    unit: { type: String, required: true },
    movementType: {
      type: String,
      enum: ['purchase', 'sale', 'sale_return', 'purchase_return', 'adjustment'],
      required: true,
    },
    quantityDelta: { type: Number, required: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    referenceType: { type: String },
    referenceId: { type: String },
    notes: { type: String },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    performedByName: { type: String },
  },
  { timestamps: true }
);

StockMovementSchema.index({ productId: 1, createdAt: -1 });
StockMovementSchema.index({ createdAt: -1 });

export const StockMovement =
  mongoose.models.StockMovement || mongoose.model<IStockMovement>('StockMovement', StockMovementSchema);
