import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Sale, PaymentStatus } from '../models/Sale';
import { Customer } from '../models/Customer';
import { Product } from '../models/Product';
import { ConstructionSite } from '../models/ConstructionSite';
import { Payment } from '../models/Payment';
import { Settings } from '../models/Settings';
import { Notification } from '../models/Notification';
import { Labourer } from '../models/Labourer';
import { LabourLedger } from '../models/LabourLedger';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { calcItemLinePaise, toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { runInTransaction } from '../utils/transaction';
import { adjustProductStock } from '../services/inventoryService';
import { addCustomerLedgerEntry } from '../services/ledgerService';
import { recordAudit } from '../utils/audit';

const saleItemInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(), // optional override only if owner/manager
  discountPercent: z.number().min(0).max(100).optional(),
  taxPercent: z.number().min(0).max(100).optional(),
  labourChargeOverride: z.number().min(0).nullable().optional(),
});

const labourAssignmentInputSchema = z.object({
  labourerId: z.string().min(1),
  wageAmount: z.number().min(0).optional(),
  notes: z.string().max(250).optional(),
});

const createSaleSchema = z.object({
  customerId: z.string().min(1),
  siteId: z.string().optional().or(z.literal('')),
  invoiceDate: z.string().optional(),
  dueDate: z.string().optional(),
  paymentMethod: z.string().min(1).default('Cash'),
  paidAmount: z.number().min(0).default(0),
  upiReference: z.string().max(100).optional(),
  notes: z.string().max(500).optional(),
  allowLabourOverride: z.boolean().optional(),
  labourAssignments: z.array(labourAssignmentInputSchema).optional(),
  items: z.array(saleItemInputSchema).min(1),
});

export async function listSales(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : '';
    const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const query: Record<string, any> = {};
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ invoiceNumber: rx }, { customerName: rx }, { customerCode: rx }];
    }
    if (status && status !== 'all') {
      query.paymentStatus = status;
    }
    if (fromDate || toDate) {
      query.invoiceDate = {};
      if (fromDate) query.invoiceDate.$gte = new Date(fromDate);
      if (toDate) {
        const d = new Date(toDate);
        d.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = d;
      }
    }

    const [items, total] = await Promise.all([
      Sale.find(query)
        .sort({ invoiceDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Sale.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function getSaleById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const sale = await Sale.findById(req.params.id).lean();
    if (!sale) throw new AppError('Invoice not found', 404);
    const payments = await Payment.find({ saleId: sale._id }).sort({ paymentDate: -1 }).lean();
    sendOk(res, { sale, payments });
  } catch (err) {
    next(err);
  }
}

export async function createSale(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = createSaleSchema.parse(req.body);

    const createdSale = await runInTransaction(async (session) => {
      const customer = await Customer.findById(input.customerId).session(session || null);
      if (!customer) throw new AppError('Customer not found', 404);

      let siteDoc = null;
      if (input.siteId) {
        siteDoc = await ConstructionSite.findById(input.siteId).session(session || null);
        if (!siteDoc) throw new AppError('Construction site not found', 404);
      }

      const settings = await Settings.findOne().session(session || null);
      const prefix = settings?.invoicePrefix || 'MX-INV';
      const invoiceNumber = await generateBusinessId(prefix, 'invoice', 4, settings?.nextInvoiceNumber || 1005);

      const canOverrideRates = req.user!.role === 'owner' || req.user!.role === 'manager';

      let subtotalPaise = 0;
      let discountTotalPaise = 0;
      let taxTotalPaise = 0;
      let labourTotalPaise = 0;
      let grandTotalPaise = 0;

      const builtItems = [];

      for (const line of input.items) {
        const product = await Product.findById(line.productId).session(session || null);
        if (!product || product.isArchived) {
          throw new AppError('One or more selected products do not exist.', 404);
        }

        const unitPricePaise =
          canOverrideRates && line.unitPrice !== undefined
            ? toPaise(line.unitPrice)
            : product.sellingPricePaise;

        const labourOverridePaise =
          canOverrideRates && line.labourChargeOverride !== undefined && line.labourChargeOverride !== null
            ? toPaise(line.labourChargeOverride)
            : null;

        const calc = calcItemLinePaise({
          quantity: line.quantity,
          unitPricePaise,
          discountPercent: line.discountPercent ?? 0,
          taxPercent: line.taxPercent ?? product.taxPercent ?? 0,
          labourRatePaise: product.labourRatePaise,
          labourOverridePaise,
        });

        subtotalPaise += calc.grossPaise;
        discountTotalPaise += calc.discountPaise;
        taxTotalPaise += calc.taxPaise;
        labourTotalPaise += calc.labourPaise;
        grandTotalPaise += calc.lineTotalPaise;

        // Deduct stock atomically
        await adjustProductStock({
          productId: String(product._id),
          quantityDelta: -line.quantity,
          movementType: 'sale',
          referenceType: 'Sale',
          referenceId: invoiceNumber,
          notes: `Sold on invoice ${invoiceNumber} to ${customer.name}`,
          performedBy: req.user!.id,
          performedByName: req.user!.name,
          allowNegativeOverride: req.user!.role === 'owner' && Boolean(settings?.allowNegativeStock),
          session,
        });

        builtItems.push({
          productId: product._id,
          productCode: product.productId,
          productName: product.name,
          unit: product.unit,
          quantity: line.quantity,
          unitPricePaise,
          purchasePricePaise: product.purchasePricePaise,
          discountPercent: line.discountPercent ?? 0,
          discountPaise: calc.discountPaise,
          taxPercent: line.taxPercent ?? product.taxPercent ?? 0,
          taxPaise: calc.taxPaise,
          labourRatePaise: product.labourRatePaise,
          labourChargePaise: calc.labourPaise,
          labourOverridden: labourOverridePaise !== null,
          lineTotalPaise: calc.lineTotalPaise,
        });
      }

      const paidAmountPaise = Math.min(grandTotalPaise, toPaise(input.paidAmount));
      const remainingAmountPaise = Math.max(0, grandTotalPaise - paidAmountPaise);
      const isCreditSale = remainingAmountPaise > 0 || input.paymentMethod === 'Credit';

      const invoiceDate = input.invoiceDate ? new Date(input.invoiceDate) : new Date();
      const dueDate = input.dueDate ? new Date(input.dueDate) : undefined;

      if (isCreditSale && remainingAmountPaise > 0 && customer.creditLimitPaise > 0) {
        const projectedBalance = customer.currentBalancePaise + remainingAmountPaise;
        if (projectedBalance > customer.creditLimitPaise && req.user!.role !== 'owner') {
          throw new AppError(
            `Credit limit exceeded for ${customer.name}. Limit: ₹${(customer.creditLimitPaise / 100).toFixed(2)}, Projected Balance: ₹${(projectedBalance / 100).toFixed(2)}.`,
            400
          );
        }
      }

      let paymentStatus: PaymentStatus = 'Paid';
      if (remainingAmountPaise > 0) {
        if (dueDate && dueDate.getTime() < Date.now()) {
          paymentStatus = 'Overdue';
        } else if (paidAmountPaise > 0) {
          paymentStatus = 'Partially Paid';
        } else {
          paymentStatus = 'Unpaid';
        }
      }

      // Resolve shifting/loading labour worker assignments
      const requestedAssignments = input.labourAssignments || [];
      const builtLabourAssignments: {
        labourerId: any;
        labourerCode: string;
        labourerName: string;
        wagePaise: number;
        notes: string;
      }[] = [];
      let labourWageTotalPaise = 0;

      if (requestedAssignments.length > 0) {
        // Deduplicate by labourerId while preserving order
        const uniqueInputs: typeof requestedAssignments = [];
        const seenIds = new Set<string>();
        for (const reqAssign of requestedAssignments) {
          if (!seenIds.has(reqAssign.labourerId)) {
            seenIds.add(reqAssign.labourerId);
            uniqueInputs.push(reqAssign);
          }
        }

        const count = uniqueInputs.length;
        const baseSplitPaise = count > 0 ? Math.floor(labourTotalPaise / count) : 0;
        let remainderPaise = count > 0 ? labourTotalPaise - baseSplitPaise * count : 0;

        for (const assign of uniqueInputs) {
          const worker = await Labourer.findById(assign.labourerId).session(session || null);
          if (!worker) {
            throw new AppError('One or more selected labourers could not be found.', 404);
          }
          let wagePaise: number;
          if (assign.wageAmount !== undefined) {
            wagePaise = toPaise(assign.wageAmount);
          } else {
            const extra = remainderPaise > 0 ? 1 : 0;
            if (remainderPaise > 0) remainderPaise -= 1;
            wagePaise = baseSplitPaise + extra;
          }
          labourWageTotalPaise += wagePaise;
          builtLabourAssignments.push({
            labourerId: worker._id,
            labourerCode: worker.labourerId,
            labourerName: worker.name,
            wagePaise,
            notes: assign.notes?.trim() || '',
          });
        }
      }

      const [sale] = await Sale.create(
        [
          {
            invoiceNumber,
            customerId: customer._id,
            customerCode: customer.customerId,
            customerName: customer.name,
            customerPhone: customer.phone,
            customerWhatsapp: customer.whatsappNumber,
            siteId: siteDoc ? siteDoc._id : undefined,
            siteName: siteDoc ? siteDoc.siteName : undefined,
            invoiceDate,
            dueDate,
            items: builtItems,
            subtotalPaise,
            discountTotalPaise,
            taxTotalPaise,
            labourTotalPaise,
            labourAssignments: builtLabourAssignments,
            labourWageTotalPaise,
            grandTotalPaise,
            paidAmountPaise,
            remainingAmountPaise,
            paymentMethod: input.paymentMethod,
            paymentStatus,
            isCreditSale,
            notes: input.notes?.trim() || '',
            status: 'completed',
            createdBy: req.user!.id,
            createdByName: req.user!.name,
          },
        ],
        { session: session || undefined }
      );

      // Update each assigned labourer's work log and payable balance
      if (builtLabourAssignments.length > 0) {
        const itemsSummary = builtItems
          .map((it) => `${it.quantity} ${it.unit} ${it.productName}`)
          .join(', ')
          .slice(0, 220);

        for (const assign of builtLabourAssignments) {
          const worker = await Labourer.findById(assign.labourerId).session(session || null);
          if (!worker) continue;
          worker.totalEarnedPaise += assign.wagePaise;
          worker.pendingPayablePaise = worker.totalEarnedPaise - worker.totalPaidPaise;
          worker.totalJobsCount += 1;
          await worker.save({ session: session || undefined });

          const entryId = await generateBusinessId('LWRK', 'labour_ledger', 4, 1001);
          await LabourLedger.create(
            [
              {
                entryId,
                labourerId: worker._id,
                labourerCode: worker.labourerId,
                labourerName: worker.name,
                entryType: 'work_earned',
                saleId: sale._id,
                invoiceNumber,
                customerName: customer.name,
                siteName: siteDoc ? siteDoc.siteName : undefined,
                itemsSummary,
                earnedPaise: assign.wagePaise,
                paidPaise: 0,
                balanceAfterPaise: worker.pendingPayablePaise,
                description:
                  assign.notes ||
                  `Shifting goods for ${invoiceNumber} (${customer.name}${siteDoc ? ` · ${siteDoc.siteName}` : ''})`,
                entryDate: invoiceDate,
                recordedBy: req.user!.id,
                recordedByName: req.user!.name,
              },
            ],
            { session: session || undefined }
          );
        }
      }

      // Record debit for full invoice in Customer Ledger if credit sale or partial payment
      if (remainingAmountPaise > 0 || isCreditSale) {
        await addCustomerLedgerEntry({
          customerId: String(customer._id),
          entryType: 'credit_sale',
          description: `Invoice ${invoiceNumber}${siteDoc ? ` (${siteDoc.siteName})` : ''}`,
          debitPaise: grandTotalPaise,
          referenceId: invoiceNumber,
          siteId: siteDoc ? String(siteDoc._id) : undefined,
          siteName: siteDoc ? siteDoc.siteName : undefined,
          entryDate: invoiceDate,
          createdBy: req.user!.id,
          session,
        });
      }

      // If any upfront payment was received, record Payment & Ledger Credit
      if (paidAmountPaise > 0) {
        const txnId = await generateBusinessId('PAY', 'payment', 4, 1001);
        await Payment.create(
          [
            {
              transactionId: txnId,
              partyType: 'customer',
              customerId: customer._id,
              partyCode: customer.customerId,
              partyName: customer.name,
              saleId: sale._id,
              invoiceNumber,
              siteId: siteDoc ? siteDoc._id : undefined,
              siteName: siteDoc ? siteDoc.siteName : undefined,
              amountPaise: paidAmountPaise,
              paymentMethod: input.paymentMethod === 'Credit' ? 'Cash' : input.paymentMethod,
              upiReference: input.upiReference?.trim(),
              paymentDate: invoiceDate,
              notes: `Payment on invoice ${invoiceNumber}`,
              recordedBy: req.user!.id,
              recordedByName: req.user!.name,
            },
          ],
          { session: session || undefined }
        );

        if (remainingAmountPaise > 0 || isCreditSale) {
          await addCustomerLedgerEntry({
            customerId: String(customer._id),
            entryType: input.paymentMethod === 'UPI' ? 'upi_payment' : 'cash_payment',
            description: `Payment (${txnId}) for ${invoiceNumber}`,
            creditPaise: paidAmountPaise,
            referenceId: txnId,
            siteId: siteDoc ? String(siteDoc._id) : undefined,
            siteName: siteDoc ? siteDoc.siteName : undefined,
            paymentMethod: input.paymentMethod === 'Credit' ? 'Cash' : input.paymentMethod,
            upiReference: input.upiReference?.trim(),
            entryDate: invoiceDate,
            createdBy: req.user!.id,
            session,
          });
        }
      }

      await Notification.create({
        type: 'new_sale',
        title: `New Invoice: ${invoiceNumber}`,
        message: `Billed ${customer.name} for ₹${(grandTotalPaise / 100).toFixed(2)} (${paymentStatus}).`,
        referenceId: invoiceNumber,
        link: '/sales',
      });

      return sale;
    });

    await recordAudit({
      req,
      action: 'CREATE_SALE',
      resource: 'Sale',
      resourceId: createdSale.invoiceNumber,
      details: { grandTotalPaise: createdSale.grandTotalPaise, paymentStatus: createdSale.paymentStatus },
    });

    sendCreated(res, createdSale, 'Invoice created successfully');
  } catch (err) {
    next(err);
  }
}

export async function returnSale(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { reason } = z.object({ reason: z.string().min(2).max(300).optional() }).parse(req.body || {});

    const updated = await runInTransaction(async (session) => {
      const sale = await Sale.findById(req.params.id).session(session || null);
      if (!sale) throw new AppError('Invoice not found', 404);
      if (sale.status === 'returned') {
        throw new AppError('This invoice has already been returned.', 400);
      }

      for (const item of sale.items) {
        await adjustProductStock({
          productId: String(item.productId),
          quantityDelta: item.quantity,
          movementType: 'sale_return',
          referenceType: 'Sale Return',
          referenceId: sale.invoiceNumber,
          notes: `Sales return for ${sale.invoiceNumber}`,
          performedBy: req.user!.id,
          performedByName: req.user!.name,
          session,
        });
      }

      if (sale.remainingAmountPaise > 0 || sale.isCreditSale) {
        await addCustomerLedgerEntry({
          customerId: String(sale.customerId),
          entryType: 'sale_return',
          description: `Sales Return Reversal for ${sale.invoiceNumber}${reason ? `: ${reason}` : ''}`,
          creditPaise: sale.remainingAmountPaise,
          referenceId: sale.invoiceNumber,
          siteId: sale.siteId ? String(sale.siteId) : undefined,
          siteName: sale.siteName,
          createdBy: req.user!.id,
          session,
        });
      }

      sale.status = 'returned';
      sale.returnedAt = new Date();
      sale.returnReason = reason || 'Customer return';
      sale.remainingAmountPaise = 0;
      await sale.save({ session: session || undefined });

      return sale;
    });

    await recordAudit({
      req,
      action: 'RETURN_SALE',
      resource: 'Sale',
      resourceId: updated.invoiceNumber,
    });

    sendOk(res, updated, 'Sales return processed and stock restored');
  } catch (err) {
    next(err);
  }
}
