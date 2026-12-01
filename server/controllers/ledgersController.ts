import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Customer } from '../models/Customer';
import { Supplier } from '../models/Supplier';
import { CustomerLedger } from '../models/CustomerLedger';
import { SupplierLedger } from '../models/SupplierLedger';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated } from '../utils/apiResponse';
import { toPaise } from '../utils/money';
import { addCustomerLedgerEntry } from '../services/ledgerService';
import { recordAudit } from '../utils/audit';

export async function getCustomerLedger(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const customer = await Customer.findById(req.params.customerId).lean();
    if (!customer) throw new AppError('Customer not found', 404);

    const entries = await CustomerLedger.find({ customerId: customer._id })
      .sort({ entryDate: 1, createdAt: 1 })
      .lean();

    const totalDebitPaise = entries.reduce((sum, e) => sum + e.debitPaise, 0);
    const totalCreditPaise = entries.reduce((sum, e) => sum + e.creditPaise, 0);
    const outstandingBalancePaise = totalDebitPaise - totalCreditPaise;

    sendOk(res, {
      customer,
      summary: {
        openingBalancePaise: customer.openingBalancePaise,
        totalDebitPaise,
        totalCreditPaise,
        outstandingBalancePaise,
      },
      entries,
    });
  } catch (err) {
    next(err);
  }
}

export async function addCustomerAdjustment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      customerId: z.string().min(1),
      type: z.enum(['debit', 'credit']),
      amount: z.number().positive(),
      description: z.string().min(2).max(300),
    });
    const input = schema.parse(req.body);
    const paise = toPaise(input.amount);

    const { customer, entry } = await addCustomerLedgerEntry({
      customerId: input.customerId,
      entryType: 'adjustment',
      description: input.description.trim(),
      debitPaise: input.type === 'debit' ? paise : 0,
      creditPaise: input.type === 'credit' ? paise : 0,
      createdBy: req.user!.id,
    });

    await recordAudit({
      req,
      action: 'LEDGER_ADJUSTMENT',
      resource: 'CustomerLedger',
      resourceId: customer.customerId,
      details: { type: input.type, amountPaise: paise },
    });

    sendCreated(res, { customer, entry }, 'Ledger adjustment recorded');
  } catch (err) {
    next(err);
  }
}

export async function getSupplierLedger(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const supplier = await Supplier.findById(req.params.supplierId).lean();
    if (!supplier) throw new AppError('Supplier not found', 404);

    const entries = await SupplierLedger.find({ supplierId: supplier._id })
      .sort({ entryDate: 1, createdAt: 1 })
      .lean();

    const totalCreditPaise = entries.reduce((sum, e) => sum + e.creditPaise, 0);
    const totalDebitPaise = entries.reduce((sum, e) => sum + e.debitPaise, 0);

    sendOk(res, {
      supplier,
      summary: {
        openingBalancePaise: supplier.openingBalancePaise,
        totalPayableCreditPaise: totalCreditPaise,
        totalPaidDebitPaise: totalDebitPaise,
        outstandingBalancePaise: supplier.currentBalancePaise,
      },
      entries,
    });
  } catch (err) {
    next(err);
  }
}
