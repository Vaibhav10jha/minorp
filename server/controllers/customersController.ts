import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Customer } from '../models/Customer';
import { Sale } from '../models/Sale';
import { Payment } from '../models/Payment';
import { CustomerLedger } from '../models/CustomerLedger';
import { ConstructionSite } from '../models/ConstructionSite';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { addCustomerLedgerEntry } from '../services/ledgerService';
import { recordAudit } from '../utils/audit';

const customerSchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().min(7).max(25),
  whatsappNumber: z.string().min(7).max(25).optional(),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().max(300).optional(),
  gstin: z.string().max(20).optional(),
  openingBalance: z.number().min(0).optional(),
  creditLimit: z.number().min(0).optional(),
  notes: z.string().max(500).optional(),
  whatsappConsent: z.boolean().optional(),
  whatsappOptOut: z.boolean().optional(),
});

export async function listCustomers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const query: Record<string, any> = { isArchived: false };

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { customerId: rx },
        { name: rx },
        { phone: rx },
        { whatsappNumber: rx },
      ];
    }

    if (filter === 'with_balance') {
      query.currentBalancePaise = { $gt: 0 };
    } else if (filter === 'settled') {
      query.currentBalancePaise = { $lte: 0 };
    } else if (filter === 'opted_out') {
      query.$or = [{ whatsappOptOut: true }, { whatsappConsent: false }];
    }

    const [items, total] = await Promise.all([
      Customer.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Customer.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = customerSchema.parse(req.body);
    const customerId = await generateBusinessId('CUST', 'customer', 4, 1001);
    const openingPaise = toPaise(input.openingBalance || 0);

    const customer = await Customer.create({
      customerId,
      name: input.name.trim(),
      phone: input.phone.trim(),
      whatsappNumber: (input.whatsappNumber || input.phone).trim(),
      email: input.email ? input.email.trim().toLowerCase() : undefined,
      address: input.address?.trim() || '',
      gstin: input.gstin?.trim().toUpperCase() || undefined,
      openingBalancePaise: openingPaise,
      currentBalancePaise: 0,
      creditLimitPaise: toPaise(input.creditLimit || 0),
      notes: input.notes?.trim() || '',
      whatsappConsent: input.whatsappConsent ?? true,
      whatsappOptOut: input.whatsappOptOut ?? false,
      consentUpdatedAt: new Date(),
    });

    if (openingPaise > 0) {
      await addCustomerLedgerEntry({
        customerId: String(customer._id),
        entryType: 'opening_balance',
        description: 'Opening balance brought forward',
        debitPaise: openingPaise,
        referenceId: customer.customerId,
        createdBy: req.user!.id,
      });
    }

    const refreshed = await Customer.findById(customer._id);

    await recordAudit({
      req,
      action: 'CREATE_CUSTOMER',
      resource: 'Customer',
      resourceId: customer.customerId,
      details: { name: customer.name },
    });

    sendCreated(res, refreshed, 'Customer created');
  } catch (err) {
    next(err);
  }
}

export async function getCustomerProfile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) throw new AppError('Customer not found', 404);

    const [sales, payments, ledger, sites] = await Promise.all([
      Sale.find({ customerId: customer._id, status: 'completed' }).sort({ invoiceDate: -1 }).lean(),
      Payment.find({ customerId: customer._id }).sort({ paymentDate: -1 }).lean(),
      CustomerLedger.find({ customerId: customer._id }).sort({ entryDate: 1, createdAt: 1 }).lean(),
      ConstructionSite.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
    ]);

    const totalPurchasesPaise = sales.reduce((sum, s) => sum + s.grandTotalPaise, 0);
    const totalPaymentsPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);
    const overdueInvoices = sales.filter(
      (s) => s.remainingAmountPaise > 0 && (s.paymentStatus === 'Overdue' || (s.dueDate && new Date(s.dueDate) < new Date()))
    );
    const overdueAmountPaise = overdueInvoices.reduce((sum, s) => sum + s.remainingAmountPaise, 0);

    // Site-wise totals
    const siteBreakdown = sites.map((site) => {
      const siteSales = sales.filter((s) => String(s.siteId) === String(site._id));
      const siteTotalPaise = siteSales.reduce((sum, s) => sum + s.grandTotalPaise, 0);
      const sitePaidPaise = siteSales.reduce((sum, s) => sum + s.paidAmountPaise, 0);
      const siteBalancePaise = siteSales.reduce((sum, s) => sum + s.remainingAmountPaise, 0);
      return {
        ...site,
        totalPurchasesPaise: siteTotalPaise,
        totalPaidPaise: sitePaidPaise,
        outstandingBalancePaise: siteBalancePaise,
        invoiceCount: siteSales.length,
      };
    });

    const onTimeInvoices = sales.filter((s) => s.paymentStatus === 'Paid').length;
    const paymentBehaviour =
      overdueInvoices.length > 0
        ? 'Needs Follow-up'
        : sales.length === 0
        ? 'New Customer'
        : onTimeInvoices === sales.length
        ? 'Prompt Payer'
        : 'Regular';

    sendOk(res, {
      customer,
      stats: {
        totalPurchasesPaise,
        totalPaymentsPaise,
        outstandingAmountPaise: customer.currentBalancePaise,
        overdueAmountPaise,
        overdueCount: overdueInvoices.length,
        totalInvoices: sales.length,
        paymentBehaviour,
      },
      sales,
      overdueInvoices,
      payments,
      ledger,
      sites: siteBreakdown,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = customerSchema.partial().parse(req.body);
    const customer = await Customer.findById(req.params.id);
    if (!customer) throw new AppError('Customer not found', 404);

    if (input.name !== undefined) customer.name = input.name.trim();
    if (input.phone !== undefined) customer.phone = input.phone.trim();
    if (input.whatsappNumber !== undefined) customer.whatsappNumber = input.whatsappNumber.trim();
    if (input.email !== undefined) customer.email = input.email ? input.email.trim().toLowerCase() : undefined;
    if (input.address !== undefined) customer.address = input.address.trim();
    if (input.gstin !== undefined) customer.gstin = input.gstin ? input.gstin.trim().toUpperCase() : undefined;
    if (input.creditLimit !== undefined) customer.creditLimitPaise = toPaise(input.creditLimit);
    if (input.notes !== undefined) customer.notes = input.notes.trim();
    if (input.whatsappConsent !== undefined) {
      customer.whatsappConsent = input.whatsappConsent;
      customer.consentUpdatedAt = new Date();
    }
    if (input.whatsappOptOut !== undefined) {
      customer.whatsappOptOut = input.whatsappOptOut;
      customer.consentUpdatedAt = new Date();
    }

    await customer.save();

    await recordAudit({
      req,
      action: 'UPDATE_CUSTOMER',
      resource: 'Customer',
      resourceId: customer.customerId,
    });

    sendOk(res, customer, 'Customer updated');
  } catch (err) {
    next(err);
  }
}

export async function deleteCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) throw new AppError('Customer not found', 404);

    if (customer.currentBalancePaise !== 0) {
      throw new AppError(
        `Cannot delete customer ${customer.name} with non-zero balance (₹${(customer.currentBalancePaise / 100).toFixed(2)}). Settle ledger first.`,
        400
      );
    }

    const salesCount = await Sale.countDocuments({ customerId: customer._id });
    if (salesCount > 0) {
      // Safeguard financial records: archive instead of hard-deleting historical ledger data
      customer.isArchived = true;
      await customer.save();
      sendOk(res, null, 'Customer has historical invoices and was archived to preserve financial records.');
      return;
    }

    await customer.deleteOne();
    await recordAudit({
      req,
      action: 'DELETE_CUSTOMER',
      resource: 'Customer',
      resourceId: customer.customerId,
    });
    sendOk(res, null, 'Customer deleted');
  } catch (err) {
    next(err);
  }
}
