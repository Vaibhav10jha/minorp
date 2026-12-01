import { ClientSession } from 'mongoose';
import { Customer } from '../models/Customer';
import { Supplier } from '../models/Supplier';
import { CustomerLedger, LedgerEntryType } from '../models/CustomerLedger';
import { SupplierLedger } from '../models/SupplierLedger';
import { AppError } from '../middleware/errorHandler';

export async function addCustomerLedgerEntry(params: {
  customerId: string;
  entryType: LedgerEntryType;
  description: string;
  debitPaise?: number;
  creditPaise?: number;
  referenceId?: string;
  siteId?: string;
  siteName?: string;
  paymentMethod?: string;
  upiReference?: string;
  entryDate?: Date;
  createdBy?: string;
  session?: ClientSession | null;
}) {
  const customer = await Customer.findById(params.customerId).session(params.session || null);
  if (!customer) {
    throw new AppError('Customer not found for ledger update', 404);
  }

  const debit = Math.max(0, Math.round(params.debitPaise || 0));
  const credit = Math.max(0, Math.round(params.creditPaise || 0));
  const balanceAfterPaise = customer.currentBalancePaise + debit - credit;

  customer.currentBalancePaise = balanceAfterPaise;
  await customer.save({ session: params.session || undefined });

  const [entry] = await CustomerLedger.create(
    [
      {
        customerId: customer._id,
        customerCode: customer.customerId,
        customerName: customer.name,
        siteId: params.siteId || undefined,
        siteName: params.siteName || undefined,
        entryDate: params.entryDate || new Date(),
        entryType: params.entryType,
        referenceId: params.referenceId,
        description: params.description,
        debitPaise: debit,
        creditPaise: credit,
        balanceAfterPaise,
        paymentMethod: params.paymentMethod,
        upiReference: params.upiReference,
        createdBy: params.createdBy,
      },
    ],
    { session: params.session || undefined }
  );

  return { customer, entry };
}

export async function addSupplierLedgerEntry(params: {
  supplierId: string;
  entryType: 'opening_balance' | 'purchase' | 'payment' | 'adjustment' | 'purchase_return';
  description: string;
  debitPaise?: number;
  creditPaise?: number;
  referenceId?: string;
  paymentMethod?: string;
  entryDate?: Date;
  createdBy?: string;
  session?: ClientSession | null;
}) {
  const supplier = await Supplier.findById(params.supplierId).session(params.session || null);
  if (!supplier) {
    throw new AppError('Supplier not found for ledger update', 404);
  }

  const debit = Math.max(0, Math.round(params.debitPaise || 0));
  const credit = Math.max(0, Math.round(params.creditPaise || 0));
  // For supplier payable: purchases increase payable (credit), payments reduce payable (debit)
  const balanceAfterPaise = supplier.currentBalancePaise + credit - debit;

  supplier.currentBalancePaise = balanceAfterPaise;
  await supplier.save({ session: params.session || undefined });

  const [entry] = await SupplierLedger.create(
    [
      {
        supplierId: supplier._id,
        supplierCode: supplier.supplierId,
        supplierName: supplier.name,
        entryDate: params.entryDate || new Date(),
        entryType: params.entryType,
        referenceId: params.referenceId,
        description: params.description,
        debitPaise: debit,
        creditPaise: credit,
        balanceAfterPaise,
        paymentMethod: params.paymentMethod,
        createdBy: params.createdBy,
      },
    ],
    { session: params.session || undefined }
  );

  return { supplier, entry };
}
