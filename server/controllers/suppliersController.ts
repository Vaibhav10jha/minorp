import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Supplier } from '../models/Supplier';
import { Purchase } from '../models/Purchase';
import { Payment } from '../models/Payment';
import { SupplierLedger } from '../models/SupplierLedger';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { addSupplierLedgerEntry } from '../services/ledgerService';
import { recordAudit } from '../utils/audit';

const supplierSchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().min(7).max(25),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().max(300).optional(),
  gstin: z.string().max(20).optional(),
  openingBalance: z.number().min(0).optional(),
  notes: z.string().max(500).optional(),
});

export async function listSuppliers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const query: Record<string, any> = { isArchived: false };
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ supplierId: rx }, { name: rx }, { phone: rx }];
    }

    const [items, total] = await Promise.all([
      Supplier.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Supplier.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function createSupplier(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = supplierSchema.parse(req.body);
    const supplierId = await generateBusinessId('SUP', 'supplier', 4, 1001);
    const openingPaise = toPaise(input.openingBalance || 0);

    const supplier = await Supplier.create({
      supplierId,
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email ? input.email.trim().toLowerCase() : undefined,
      address: input.address?.trim() || '',
      gstin: input.gstin?.trim().toUpperCase() || undefined,
      openingBalancePaise: openingPaise,
      currentBalancePaise: 0,
      notes: input.notes?.trim() || '',
    });

    if (openingPaise > 0) {
      await addSupplierLedgerEntry({
        supplierId: String(supplier._id),
        entryType: 'opening_balance',
        description: 'Opening payable balance',
        creditPaise: openingPaise,
        referenceId: supplier.supplierId,
        createdBy: req.user!.id,
      });
    }

    const refreshed = await Supplier.findById(supplier._id);
    await recordAudit({
      req,
      action: 'CREATE_SUPPLIER',
      resource: 'Supplier',
      resourceId: supplier.supplierId,
    });
    sendCreated(res, refreshed, 'Supplier created');
  } catch (err) {
    next(err);
  }
}

export async function getSupplierProfile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const supplier = await Supplier.findById(req.params.id).lean();
    if (!supplier) throw new AppError('Supplier not found', 404);

    const [purchases, payments, ledger] = await Promise.all([
      Purchase.find({ supplierId: supplier._id }).sort({ purchaseDate: -1 }).lean(),
      Payment.find({ supplierId: supplier._id }).sort({ paymentDate: -1 }).lean(),
      SupplierLedger.find({ supplierId: supplier._id }).sort({ entryDate: 1, createdAt: 1 }).lean(),
    ]);

    sendOk(res, {
      supplier,
      purchases,
      payments,
      ledger,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateSupplier(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = supplierSchema.partial().parse(req.body);
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) throw new AppError('Supplier not found', 404);

    if (input.name !== undefined) supplier.name = input.name.trim();
    if (input.phone !== undefined) supplier.phone = input.phone.trim();
    if (input.email !== undefined) supplier.email = input.email ? input.email.trim().toLowerCase() : undefined;
    if (input.address !== undefined) supplier.address = input.address.trim();
    if (input.gstin !== undefined) supplier.gstin = input.gstin ? input.gstin.trim().toUpperCase() : undefined;
    if (input.notes !== undefined) supplier.notes = input.notes.trim();

    await supplier.save();
    sendOk(res, supplier, 'Supplier updated');
  } catch (err) {
    next(err);
  }
}

export async function deleteSupplier(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) throw new AppError('Supplier not found', 404);

    if (supplier.currentBalancePaise !== 0) {
      throw new AppError('Cannot delete supplier with pending payable balance.', 400);
    }

    const purchaseCount = await Purchase.countDocuments({ supplierId: supplier._id });
    if (purchaseCount > 0) {
      supplier.isArchived = true;
      await supplier.save();
      sendOk(res, null, 'Supplier archived to preserve purchase history.');
      return;
    }

    await supplier.deleteOne();
    sendOk(res, null, 'Supplier deleted');
  } catch (err) {
    next(err);
  }
}
