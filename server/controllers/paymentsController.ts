import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Payment } from '../models/Payment';
import { Sale } from '../models/Sale';
import { Purchase } from '../models/Purchase';
import { Customer } from '../models/Customer';
import { Supplier } from '../models/Supplier';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { runInTransaction } from '../utils/transaction';
import { addCustomerLedgerEntry, addSupplierLedgerEntry } from '../services/ledgerService';
import { recordAudit } from '../utils/audit';

const paymentSchema = z.object({
  partyType: z.enum(['customer', 'supplier']).default('customer'),
  partyId: z.string().min(1),
  saleId: z.string().optional().or(z.literal('')),
  purchaseId: z.string().optional().or(z.literal('')),
  siteId: z.string().optional().or(z.literal('')),
  amount: z.number().positive(),
  paymentMethod: z.string().min(1),
  upiReference: z.string().max(100).optional(),
  paymentDate: z.string().optional(),
  notes: z.string().max(400).optional(),
  idempotencyKey: z.string().max(120).optional(),
});

export async function listPayments(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const partyType = typeof req.query.partyType === 'string' ? req.query.partyType : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const query: Record<string, any> = {};
    if (partyType === 'customer' || partyType === 'supplier') {
      query.partyType = partyType;
    }
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ transactionId: rx }, { partyName: rx }, { invoiceNumber: rx }, { upiReference: rx }];
    }

    const [items, total] = await Promise.all([
      Payment.find(query)
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payment.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function createPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = paymentSchema.parse(req.body);
    const amountPaise = toPaise(input.amount);
    if (amountPaise <= 0) throw new AppError('Payment amount must be greater than zero.', 400);

    if (input.idempotencyKey) {
      const duplicate = await Payment.findOne({ idempotencyKey: input.idempotencyKey });
      if (duplicate) {
        throw new AppError('Duplicate payment detected and prevented.', 409);
      }
    }

    const createdPayment = await runInTransaction(async (session) => {
      const txnId = await generateBusinessId('PAY', 'payment', 4, 1001);
      const paymentDate = input.paymentDate ? new Date(input.paymentDate) : new Date();

      if (input.partyType === 'customer') {
        const customer = await Customer.findById(input.partyId).session(session || null);
        if (!customer) throw new AppError('Customer not found', 404);

        let saleDoc = null;
        if (input.saleId) {
          saleDoc = await Sale.findById(input.saleId).session(session || null);
          if (!saleDoc) throw new AppError('Invoice not found', 404);
          if (amountPaise > saleDoc.remainingAmountPaise) {
            throw new AppError(
              `Payment amount (₹${(amountPaise / 100).toFixed(2)}) exceeds remaining invoice balance (₹${(saleDoc.remainingAmountPaise / 100).toFixed(2)}).`,
              400
            );
          }

          saleDoc.paidAmountPaise += amountPaise;
          saleDoc.remainingAmountPaise = Math.max(0, saleDoc.grandTotalPaise - saleDoc.paidAmountPaise);
          if (saleDoc.remainingAmountPaise === 0) {
            saleDoc.paymentStatus = 'Paid';
          } else {
            const isPastDue = saleDoc.dueDate && new Date(saleDoc.dueDate).getTime() < Date.now();
            saleDoc.paymentStatus = isPastDue ? 'Overdue' : 'Partially Paid';
          }
          await saleDoc.save({ session: session || undefined });
        }

        const [payment] = await Payment.create(
          [
            {
              transactionId: txnId,
              partyType: 'customer',
              customerId: customer._id,
              partyCode: customer.customerId,
              partyName: customer.name,
              saleId: saleDoc ? saleDoc._id : undefined,
              invoiceNumber: saleDoc ? saleDoc.invoiceNumber : undefined,
              siteId: saleDoc?.siteId || (input.siteId ? input.siteId : undefined),
              siteName: saleDoc?.siteName,
              amountPaise,
              paymentMethod: input.paymentMethod,
              upiReference: input.upiReference?.trim() || undefined,
              paymentDate,
              notes: input.notes?.trim() || '',
              idempotencyKey: input.idempotencyKey || undefined,
              recordedBy: req.user!.id,
              recordedByName: req.user!.name,
            },
          ],
          { session: session || undefined }
        );

        await addCustomerLedgerEntry({
          customerId: String(customer._id),
          entryType: input.paymentMethod === 'UPI' ? 'upi_payment' : input.paymentMethod === 'Cash' ? 'cash_payment' : 'payment',
          description: saleDoc
            ? `Payment (${txnId}) for Invoice ${saleDoc.invoiceNumber}`
            : `On-account payment (${txnId})`,
          creditPaise: amountPaise,
          referenceId: txnId,
          siteId: saleDoc?.siteId ? String(saleDoc.siteId) : undefined,
          siteName: saleDoc?.siteName,
          paymentMethod: input.paymentMethod,
          upiReference: input.upiReference?.trim(),
          entryDate: paymentDate,
          createdBy: req.user!.id,
          session,
        });

        return payment;
      } else {
        const supplier = await Supplier.findById(input.partyId).session(session || null);
        if (!supplier) throw new AppError('Supplier not found', 404);

        let purchaseDoc = null;
        if (input.purchaseId) {
          purchaseDoc = await Purchase.findById(input.purchaseId).session(session || null);
          if (!purchaseDoc) throw new AppError('Purchase record not found', 404);
          if (amountPaise > purchaseDoc.remainingAmountPaise) {
            throw new AppError('Payment exceeds remaining purchase payable balance.', 400);
          }

          purchaseDoc.paidAmountPaise += amountPaise;
          purchaseDoc.remainingAmountPaise = Math.max(0, purchaseDoc.grandTotalPaise - purchaseDoc.paidAmountPaise);
          purchaseDoc.paymentStatus =
            purchaseDoc.remainingAmountPaise === 0 ? 'Paid' : 'Partially Paid';
          await purchaseDoc.save({ session: session || undefined });
        }

        const [payment] = await Payment.create(
          [
            {
              transactionId: txnId,
              partyType: 'supplier',
              supplierId: supplier._id,
              partyCode: supplier.supplierId,
              partyName: supplier.name,
              purchaseId: purchaseDoc ? purchaseDoc._id : undefined,
              purchaseCode: purchaseDoc ? purchaseDoc.purchaseId : undefined,
              amountPaise,
              paymentMethod: input.paymentMethod,
              upiReference: input.upiReference?.trim() || undefined,
              paymentDate,
              notes: input.notes?.trim() || '',
              idempotencyKey: input.idempotencyKey || undefined,
              recordedBy: req.user!.id,
              recordedByName: req.user!.name,
            },
          ],
          { session: session || undefined }
        );

        await addSupplierLedgerEntry({
          supplierId: String(supplier._id),
          entryType: 'payment',
          description: purchaseDoc
            ? `Supplier payment (${txnId}) for ${purchaseDoc.purchaseId}`
            : `Supplier on-account payment (${txnId})`,
          debitPaise: amountPaise,
          referenceId: txnId,
          paymentMethod: input.paymentMethod,
          entryDate: paymentDate,
          createdBy: req.user!.id,
          session,
        });

        return payment;
      }
    });

    await recordAudit({
      req,
      action: 'RECORD_PAYMENT',
      resource: 'Payment',
      resourceId: createdPayment.transactionId,
      details: { amountPaise: createdPayment.amountPaise, partyType: createdPayment.partyType },
    });

    sendCreated(res, createdPayment, 'Payment recorded and ledger updated');
  } catch (err) {
    next(err);
  }
}
