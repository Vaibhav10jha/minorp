import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Purchase } from '../models/Purchase';
import { Supplier } from '../models/Supplier';
import { Product } from '../models/Product';
import { Payment } from '../models/Payment';
import { Notification } from '../models/Notification';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { calcItemLinePaise, toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { runInTransaction } from '../utils/transaction';
import { adjustProductStock } from '../services/inventoryService';
import { addSupplierLedgerEntry } from '../services/ledgerService';
import { recordAudit } from '../utils/audit';

const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  supplierInvoiceNumber: z.string().max(80).optional(),
  purchaseDate: z.string().optional(),
  paymentMethod: z.string().default('Bank Transfer'),
  paidAmount: z.number().min(0).default(0),
  notes: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().positive(),
        purchasePrice: z.number().min(0),
        discountPercent: z.number().min(0).max(100).optional(),
        taxPercent: z.number().min(0).max(100).optional(),
      })
    )
    .min(1),
});

export async function listPurchases(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const query: Record<string, any> = {};
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ purchaseId: rx }, { supplierName: rx }, { supplierInvoiceNumber: rx }];
    }

    const [items, total] = await Promise.all([
      Purchase.find(query)
        .sort({ purchaseDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Purchase.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function createPurchase(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = purchaseSchema.parse(req.body);

    const created = await runInTransaction(async (session) => {
      const supplier = await Supplier.findById(input.supplierId).session(session || null);
      if (!supplier) throw new AppError('Supplier not found', 404);

      const purchaseId = await generateBusinessId('PUR', 'purchase', 4, 1001);

      let subtotalPaise = 0;
      let discountTotalPaise = 0;
      let taxTotalPaise = 0;
      let grandTotalPaise = 0;
      const builtItems = [];

      for (const line of input.items) {
        const product = await Product.findById(line.productId).session(session || null);
        if (!product) throw new AppError('Product not found', 404);

        const unitPricePaise = toPaise(line.purchasePrice);
        const calc = calcItemLinePaise({
          quantity: line.quantity,
          unitPricePaise,
          discountPercent: line.discountPercent ?? 0,
          taxPercent: line.taxPercent ?? product.taxPercent ?? 0,
          labourRatePaise: 0,
        });

        subtotalPaise += calc.grossPaise;
        discountTotalPaise += calc.discountPaise;
        taxTotalPaise += calc.taxPaise;
        grandTotalPaise += calc.lineTotalPaise;

        // Update latest purchase price and increase stock
        product.purchasePricePaise = unitPricePaise;
        await product.save({ session: session || undefined });

        await adjustProductStock({
          productId: String(product._id),
          quantityDelta: line.quantity,
          movementType: 'purchase',
          referenceType: 'Purchase',
          referenceId: purchaseId,
          notes: `Purchased from ${supplier.name} (${purchaseId})`,
          performedBy: req.user!.id,
          performedByName: req.user!.name,
          session,
        });

        builtItems.push({
          productId: product._id,
          productCode: product.productId,
          productName: product.name,
          unit: product.unit,
          quantity: line.quantity,
          purchasePricePaise: unitPricePaise,
          discountPercent: line.discountPercent ?? 0,
          discountPaise: calc.discountPaise,
          taxPercent: line.taxPercent ?? product.taxPercent ?? 0,
          taxPaise: calc.taxPaise,
          lineTotalPaise: calc.lineTotalPaise,
        });
      }

      const paidAmountPaise = Math.min(grandTotalPaise, toPaise(input.paidAmount));
      const remainingAmountPaise = Math.max(0, grandTotalPaise - paidAmountPaise);
      const paymentStatus =
        remainingAmountPaise === 0 ? 'Paid' : paidAmountPaise > 0 ? 'Partially Paid' : 'Unpaid';
      const purchaseDate = input.purchaseDate ? new Date(input.purchaseDate) : new Date();

      const [purchase] = await Purchase.create(
        [
          {
            purchaseId,
            supplierInvoiceNumber: input.supplierInvoiceNumber?.trim() || '',
            supplierId: supplier._id,
            supplierCode: supplier.supplierId,
            supplierName: supplier.name,
            purchaseDate,
            items: builtItems,
            subtotalPaise,
            discountTotalPaise,
            taxTotalPaise,
            grandTotalPaise,
            paidAmountPaise,
            remainingAmountPaise,
            paymentStatus,
            paymentMethod: input.paymentMethod,
            notes: input.notes?.trim() || '',
            status: 'completed',
            createdBy: req.user!.id,
            createdByName: req.user!.name,
          },
        ],
        { session: session || undefined }
      );

      await addSupplierLedgerEntry({
        supplierId: String(supplier._id),
        entryType: 'purchase',
        description: `Purchase ${purchaseId}`,
        creditPaise: grandTotalPaise,
        referenceId: purchaseId,
        entryDate: purchaseDate,
        createdBy: req.user!.id,
        session,
      });

      if (paidAmountPaise > 0) {
        const txnId = await generateBusinessId('PAY', 'payment', 4, 1001);
        await Payment.create(
          [
            {
              transactionId: txnId,
              partyType: 'supplier',
              supplierId: supplier._id,
              partyCode: supplier.supplierId,
              partyName: supplier.name,
              purchaseId: purchase._id,
              purchaseCode: purchaseId,
              amountPaise: paidAmountPaise,
              paymentMethod: input.paymentMethod,
              paymentDate: purchaseDate,
              notes: `Supplier payment on ${purchaseId}`,
              recordedBy: req.user!.id,
              recordedByName: req.user!.name,
            },
          ],
          { session: session || undefined }
        );

        await addSupplierLedgerEntry({
          supplierId: String(supplier._id),
          entryType: 'payment',
          description: `Payment ${txnId} for ${purchaseId}`,
          debitPaise: paidAmountPaise,
          referenceId: txnId,
          paymentMethod: input.paymentMethod,
          entryDate: purchaseDate,
          createdBy: req.user!.id,
          session,
        });
      }

      await Notification.create({
        type: 'new_purchase',
        title: `New Purchase: ${purchaseId}`,
        message: `Stock received from ${supplier.name} worth ₹${(grandTotalPaise / 100).toFixed(2)}.`,
        referenceId: purchaseId,
        link: '/purchases',
      });

      return purchase;
    });

    await recordAudit({
      req,
      action: 'CREATE_PURCHASE',
      resource: 'Purchase',
      resourceId: created.purchaseId,
    });

    sendCreated(res, created, 'Purchase recorded and stock updated');
  } catch (err) {
    next(err);
  }
}

export async function returnPurchase(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const updated = await runInTransaction(async (session) => {
      const purchase = await Purchase.findById(req.params.id).session(session || null);
      if (!purchase) throw new AppError('Purchase not found', 404);
      if (purchase.status === 'returned') {
        throw new AppError('Purchase already returned.', 400);
      }

      for (const item of purchase.items) {
        await adjustProductStock({
          productId: String(item.productId),
          quantityDelta: -item.quantity,
          movementType: 'purchase_return',
          referenceType: 'Purchase Return',
          referenceId: purchase.purchaseId,
          notes: `Purchase return for ${purchase.purchaseId}`,
          performedBy: req.user!.id,
          performedByName: req.user!.name,
          allowNegativeOverride: req.user!.role === 'owner',
          session,
        });
      }

      if (purchase.remainingAmountPaise > 0) {
        await addSupplierLedgerEntry({
          supplierId: String(purchase.supplierId),
          entryType: 'purchase_return',
          description: `Purchase Return Reversal for ${purchase.purchaseId}`,
          debitPaise: purchase.remainingAmountPaise,
          referenceId: purchase.purchaseId,
          createdBy: req.user!.id,
          session,
        });
      }

      purchase.status = 'returned';
      purchase.returnedAt = new Date();
      purchase.remainingAmountPaise = 0;
      await purchase.save({ session: session || undefined });
      return purchase;
    });

    sendOk(res, updated, 'Purchase return processed and stock adjusted');
  } catch (err) {
    next(err);
  }
}
