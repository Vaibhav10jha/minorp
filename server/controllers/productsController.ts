import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Product } from '../models/Product';
import { Category } from '../models/Category';
import { Supplier } from '../models/Supplier';
import { StockMovement } from '../models/StockMovement';
import { Sale } from '../models/Sale';
import { Purchase } from '../models/Purchase';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { adjustProductStock } from '../services/inventoryService';
import { recordAudit } from '../utils/audit';

const productSchema = z.object({
  name: z.string().min(2).max(150),
  category: z.string().min(1).max(80),
  description: z.string().max(400).optional(),
  unit: z.string().min(1).max(40),
  purchasePrice: z.number().min(0),
  sellingPrice: z.number().min(0),
  taxPercent: z.number().min(0).max(100).optional(),
  currentStock: z.number().min(0).optional(),
  minStockThreshold: z.number().min(0).optional(),
  labourRate: z.number().min(0).optional(),
  supplierId: z.string().optional().or(z.literal('')),
});

export async function listCategories(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const categories = await Category.find().sort({ name: 1 }).lean();
    sendOk(res, categories);
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { name, description } = z
      .object({ name: z.string().min(2).max(80), description: z.string().max(250).optional() })
      .parse(req.body);
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const cat = await Category.create({ name: name.trim(), slug, description: description?.trim() || '' });
    sendCreated(res, cat, 'Category created');
  } catch (err) {
    next(err);
  }
}

export async function listProducts(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const lowStock = req.query.lowStock === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));

    const query: Record<string, any> = { isArchived: false };
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ productId: rx }, { name: rx }, { category: rx }];
    }
    if (category && category !== 'all') {
      query.category = category;
    }
    if (lowStock) {
      query.$expr = { $lte: ['$currentStock', '$minStockThreshold'] };
    }

    const [items, total] = await Promise.all([
      Product.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = productSchema.parse(req.body);
    const productId = await generateBusinessId('PROD', 'product', 4, 1001);

    let categoryDoc = await Category.findOne({ name: new RegExp(`^${escapeRegex(input.category.trim())}$`, 'i') });
    if (!categoryDoc) {
      const slug = input.category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      categoryDoc = await Category.create({ name: input.category.trim(), slug });
    }

    let supplierName = '';
    let supplierObjectId;
    if (input.supplierId) {
      const sup = await Supplier.findById(input.supplierId);
      if (sup) {
        supplierObjectId = sup._id;
        supplierName = sup.name;
      }
    }

    const initialStock = input.currentStock || 0;
    const product = await Product.create({
      productId,
      name: input.name.trim(),
      category: categoryDoc.name,
      categoryId: categoryDoc._id,
      description: input.description?.trim() || '',
      unit: input.unit.trim(),
      purchasePricePaise: toPaise(input.purchasePrice),
      sellingPricePaise: toPaise(input.sellingPrice),
      taxPercent: input.taxPercent ?? 18,
      currentStock: initialStock,
      minStockThreshold: input.minStockThreshold ?? 10,
      labourRatePaise: toPaise(input.labourRate || 0),
      supplierId: supplierObjectId,
      supplierName,
    });

    if (initialStock > 0) {
      await StockMovement.create({
        productId: product._id,
        productCode: product.productId,
        productName: product.name,
        unit: product.unit,
        movementType: 'adjustment',
        quantityDelta: initialStock,
        previousStock: 0,
        newStock: initialStock,
        referenceType: 'Opening Stock',
        referenceId: product.productId,
        notes: 'Initial opening stock on product creation',
        performedBy: req.user!.id,
        performedByName: req.user!.name,
      });
    }

    await recordAudit({
      req,
      action: 'CREATE_PRODUCT',
      resource: 'Product',
      resourceId: product.productId,
    });

    sendCreated(res, product, 'Product created');
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = productSchema.partial().parse(req.body);
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError('Product not found', 404);

    if (input.name !== undefined) product.name = input.name.trim();
    if (input.category !== undefined) {
      let categoryDoc = await Category.findOne({ name: new RegExp(`^${escapeRegex(input.category.trim())}$`, 'i') });
      if (!categoryDoc) {
        const slug = input.category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
        categoryDoc = await Category.create({ name: input.category.trim(), slug });
      }
      product.category = categoryDoc.name;
      product.categoryId = categoryDoc._id;
    }
    if (input.description !== undefined) product.description = input.description.trim();
    if (input.unit !== undefined) product.unit = input.unit.trim();
    if (input.purchasePrice !== undefined) product.purchasePricePaise = toPaise(input.purchasePrice);
    if (input.sellingPrice !== undefined) product.sellingPricePaise = toPaise(input.sellingPrice);
    if (input.taxPercent !== undefined) product.taxPercent = input.taxPercent;
    if (input.minStockThreshold !== undefined) product.minStockThreshold = input.minStockThreshold;
    if (input.labourRate !== undefined) product.labourRatePaise = toPaise(input.labourRate);
    if (input.supplierId !== undefined) {
      if (input.supplierId) {
        const sup = await Supplier.findById(input.supplierId);
        if (sup) {
          product.supplierId = sup._id;
          product.supplierName = sup.name;
        }
      } else {
        product.supplierId = undefined;
        product.supplierName = '';
      }
    }

    await product.save();
    await recordAudit({
      req,
      action: 'UPDATE_PRODUCT',
      resource: 'Product',
      resourceId: product.productId,
    });
    sendOk(res, product, 'Product updated');
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError('Product not found', 404);

    const [usedInSales, usedInPurchases] = await Promise.all([
      Sale.countDocuments({ 'items.productId': product._id }),
      Purchase.countDocuments({ 'items.productId': product._id }),
    ]);

    if (usedInSales > 0 || usedInPurchases > 0) {
      product.isArchived = true;
      await product.save();
      sendOk(res, null, 'Product archived to preserve historical invoices and purchases.');
      return;
    }

    await product.deleteOne();
    sendOk(res, null, 'Product deleted');
  } catch (err) {
    next(err);
  }
}

export async function getInventoryOverview(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const [products, movements] = await Promise.all([
      Product.find({ isArchived: false }).sort({ name: 1 }).lean(),
      StockMovement.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);

    let totalCostValuationPaise = 0;
    let totalRetailValuationPaise = 0;
    const lowStockProducts = [];

    for (const p of products) {
      const qty = Math.max(0, p.currentStock);
      totalCostValuationPaise += Math.round(qty * p.purchasePricePaise);
      totalRetailValuationPaise += Math.round(qty * p.sellingPricePaise);
      if (p.currentStock <= p.minStockThreshold) {
        lowStockProducts.push(p);
      }
    }

    const sortedByVelocity = [...products].sort((a, b) => b.totalSoldQty - a.totalSoldQty);
    const fastMoving = sortedByVelocity.slice(0, 5);
    const slowMoving = [...products].sort((a, b) => a.totalSoldQty - b.totalSoldQty).slice(0, 5);

    sendOk(res, {
      products,
      lowStockProducts,
      movements,
      valuation: {
        totalProducts: products.length,
        lowStockCount: lowStockProducts.length,
        totalCostValuationPaise,
        totalRetailValuationPaise,
      },
      fastMoving,
      slowMoving,
    });
  } catch (err) {
    next(err);
  }
}

export async function adjustInventoryStock(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      productId: z.string().min(1),
      quantityDelta: z.number().refine((v) => v !== 0, 'Adjustment quantity cannot be zero'),
      notes: z.string().min(2).max(300),
    });
    const input = schema.parse(req.body);

    const updated = await adjustProductStock({
      productId: input.productId,
      quantityDelta: input.quantityDelta,
      movementType: 'adjustment',
      referenceType: 'Manual Adjustment',
      notes: input.notes.trim(),
      performedBy: req.user!.id,
      performedByName: req.user!.name,
      allowNegativeOverride: req.user!.role === 'owner',
    });

    await recordAudit({
      req,
      action: 'STOCK_ADJUSTMENT',
      resource: 'Product',
      resourceId: updated.productId,
      details: { quantityDelta: input.quantityDelta, notes: input.notes },
    });

    sendOk(res, updated, 'Stock adjusted');
  } catch (err) {
    next(err);
  }
}

export async function getProductHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const product = await Product.findById(req.params.id).lean();
    if (!product) throw new AppError('Product not found', 404);

    const [movements, recentSales, recentPurchases] = await Promise.all([
      StockMovement.find({ productId: product._id }).sort({ createdAt: -1 }).limit(50).lean(),
      Sale.find({ 'items.productId': product._id }).sort({ invoiceDate: -1 }).limit(20).lean(),
      Purchase.find({ 'items.productId': product._id }).sort({ purchaseDate: -1 }).limit(20).lean(),
    ]);

    sendOk(res, { product, movements, recentSales, recentPurchases });
  } catch (err) {
    next(err);
  }
}
