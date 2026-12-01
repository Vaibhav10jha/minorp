import { ClientSession } from 'mongoose';
import { Product } from '../models/Product';
import { StockMovement } from '../models/StockMovement';
import { Settings } from '../models/Settings';
import { Notification } from '../models/Notification';
import { AppError } from '../middleware/errorHandler';

export async function adjustProductStock(params: {
  productId: string;
  quantityDelta: number;
  movementType: 'purchase' | 'sale' | 'sale_return' | 'purchase_return' | 'adjustment';
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  performedBy?: string;
  performedByName?: string;
  allowNegativeOverride?: boolean;
  session?: ClientSession | null;
}) {
  const { productId, quantityDelta, movementType, session } = params;
  const product = await Product.findById(productId).session(session || null);
  if (!product) {
    throw new AppError('Product not found for stock adjustment', 404);
  }

  const settings = await Settings.findOne().session(session || null);
  const allowNegative = Boolean(params.allowNegativeOverride || settings?.allowNegativeStock);

  const previousStock = product.currentStock;
  const newStock = Number((previousStock + quantityDelta).toFixed(3));

  if (newStock < 0 && !allowNegative) {
    throw new AppError(
      `Insufficient stock for ${product.name} (${product.productId}). Available: ${previousStock} ${product.unit}, Requested reduction: ${Math.abs(quantityDelta)} ${product.unit}.`,
      400
    );
  }

  product.currentStock = newStock;
  if (movementType === 'sale' && quantityDelta < 0) {
    product.totalSoldQty = Number((product.totalSoldQty + Math.abs(quantityDelta)).toFixed(3));
    product.lastSoldAt = new Date();
  } else if (movementType === 'sale_return' && quantityDelta > 0) {
    product.totalSoldQty = Math.max(0, Number((product.totalSoldQty - quantityDelta).toFixed(3)));
  }

  await product.save({ session: session || undefined });

  await StockMovement.create(
    [
      {
        productId: product._id,
        productCode: product.productId,
        productName: product.name,
        unit: product.unit,
        movementType,
        quantityDelta,
        previousStock,
        newStock,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        notes: params.notes,
        performedBy: params.performedBy,
        performedByName: params.performedByName,
      },
    ],
    { session: session || undefined }
  );

  // Trigger low-stock notification if crossing threshold
  if (newStock <= product.minStockThreshold) {
    await Notification.create({
      type: 'low_inventory',
      title: `Low Stock Alert: ${product.name}`,
      message: `${product.name} (${product.productId}) is at ${newStock} ${product.unit} (threshold: ${product.minStockThreshold} ${product.unit}).`,
      referenceId: product.productId,
      link: '/inventory',
    });
  }

  return product;
}
