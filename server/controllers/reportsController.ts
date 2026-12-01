import { Response, NextFunction } from 'express';
import { startOfDay, subDays, format } from 'date-fns';
import { Sale } from '../models/Sale';
import { Purchase } from '../models/Purchase';
import { Payment } from '../models/Payment';
import { Expense } from '../models/Expense';
import { Customer } from '../models/Customer';
import { Supplier } from '../models/Supplier';
import { Product } from '../models/Product';
import { Delivery } from '../models/Delivery';
import { WhatsAppReminder } from '../models/WhatsAppReminder';
import { Labourer } from '../models/Labourer';
import { AuthenticatedRequest } from '../middleware/auth';
import { sendOk } from '../utils/apiResponse';
import { escapeRegex } from '../utils/regex';
import { syncOverdueInvoices } from '../services/reminderService';

export async function getDashboardData(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    await syncOverdueInvoices();
    const todayStart = startOfDay(new Date());
    const last14Start = startOfDay(subDays(new Date(), 13));

    const [sales, purchases, expenses, customers, products, deliveries, payments, failedReminders] =
      await Promise.all([
        Sale.find({ status: 'completed' }).sort({ invoiceDate: -1 }).lean(),
        Purchase.find({ status: 'completed' }).sort({ purchaseDate: -1 }).lean(),
        Expense.find().sort({ expenseDate: -1 }).lean(),
        Customer.find({ isArchived: false }).lean(),
        Product.find({ isArchived: false }).lean(),
        Delivery.find({ status: { $nin: ['Delivered', 'Cancelled'] } }).sort({ createdAt: -1 }).lean(),
        Payment.find().sort({ paymentDate: -1 }).limit(10).lean(),
        WhatsAppReminder.find({ deliveryStatus: 'failed' }).sort({ createdAt: -1 }).limit(10).lean(),
      ]);

    const todaysSalesPaise = sales
      .filter((s) => new Date(s.invoiceDate) >= todayStart)
      .reduce((sum, s) => sum + s.grandTotalPaise, 0);

    const todaysPurchasesPaise = purchases
      .filter((p) => new Date(p.purchaseDate) >= todayStart)
      .reduce((sum, p) => sum + p.grandTotalPaise, 0);

    const totalRevenuePaise = sales.reduce((sum, s) => sum + s.grandTotalPaise, 0);
    const totalCashCollectedPaise = sales.reduce((sum, s) => sum + s.paidAmountPaise, 0);
    const totalExpensesPaise = expenses.reduce((sum, e) => sum + e.amountPaise, 0);

    let cogsPaise = 0;
    const categorySalesMap: Record<string, number> = {};
    const productSalesMap: Record<string, { name: string; revenuePaise: number; qty: number }> = {};

    const productCatLookup = new Map(products.map((p) => [String(p._id), p.category]));

    for (const s of sales) {
      for (const item of s.items) {
        cogsPaise += Math.round(item.quantity * (item.purchasePricePaise || 0));
        const cat = productCatLookup.get(String(item.productId)) || 'Other';
        categorySalesMap[cat] = (categorySalesMap[cat] || 0) + item.lineTotalPaise;

        const key = String(item.productId);
        if (!productSalesMap[key]) {
          productSalesMap[key] = { name: item.productName, revenuePaise: 0, qty: 0 };
        }
        productSalesMap[key].revenuePaise += item.lineTotalPaise;
        productSalesMap[key].qty += item.quantity;
      }
    }

    const grossProfitPaise = totalRevenuePaise - cogsPaise;
    const netProfitPaise = grossProfitPaise - totalExpensesPaise;

    const totalOutstandingUdhaarPaise = customers.reduce(
      (sum, c) => sum + Math.max(0, c.currentBalancePaise),
      0
    );

    const overdueSales = sales.filter((s) => s.paymentStatus === 'Overdue' && s.remainingAmountPaise > 0);
    const totalOverduePaise = overdueSales.reduce((sum, s) => sum + s.remainingAmountPaise, 0);

    const upcomingSales = sales.filter(
      (s) =>
        s.remainingAmountPaise > 0 &&
        s.paymentStatus !== 'Overdue' &&
        s.dueDate &&
        new Date(s.dueDate) >= todayStart
    );

    const lowStockProducts = products.filter((p) => p.currentStock <= p.minStockThreshold);
    const totalStockValuationPaise = products.reduce(
      (sum, p) => sum + Math.round(Math.max(0, p.currentStock) * p.purchasePricePaise),
      0
    );

    // Build 14-day Sales vs Purchases vs Expenses chart series
    const dailyMap: Record<string, { date: string; sales: number; purchases: number; expenses: number }> = {};
    for (let i = 13; i >= 0; i--) {
      const d = subDays(new Date(), i);
      const key = format(d, 'dd MMM');
      dailyMap[key] = { date: key, sales: 0, purchases: 0, expenses: 0 };
    }

    for (const s of sales) {
      if (new Date(s.invoiceDate) >= last14Start) {
        const key = format(new Date(s.invoiceDate), 'dd MMM');
        if (dailyMap[key]) dailyMap[key].sales += s.grandTotalPaise / 100;
      }
    }
    for (const p of purchases) {
      if (new Date(p.purchaseDate) >= last14Start) {
        const key = format(new Date(p.purchaseDate), 'dd MMM');
        if (dailyMap[key]) dailyMap[key].purchases += p.grandTotalPaise / 100;
      }
    }
    for (const e of expenses) {
      if (new Date(e.expenseDate) >= last14Start) {
        const key = format(new Date(e.expenseDate), 'dd MMM');
        if (dailyMap[key]) dailyMap[key].expenses += e.amountPaise / 100;
      }
    }

    // Payment method distribution
    const methodMap: Record<string, number> = {};
    for (const p of await Payment.find({ partyType: 'customer' }).lean()) {
      methodMap[p.paymentMethod] = (methodMap[p.paymentMethod] || 0) + p.amountPaise / 100;
    }

    // Top Customers
    const custSalesMap: Record<string, { name: string; totalPaise: number; balancePaise: number }> = {};
    for (const c of customers) {
      custSalesMap[String(c._id)] = { name: c.name, totalPaise: 0, balancePaise: c.currentBalancePaise };
    }
    for (const s of sales) {
      const k = String(s.customerId);
      if (custSalesMap[k]) custSalesMap[k].totalPaise += s.grandTotalPaise;
    }

    sendOk(res, {
      kpis: {
        todaysSalesPaise,
        todaysPurchasesPaise,
        totalRevenuePaise,
        totalCashCollectedPaise,
        totalExpensesPaise,
        grossProfitPaise,
        netProfitPaise,
        totalOutstandingUdhaarPaise,
        totalOverduePaise,
        totalCustomers: customers.length,
        totalProducts: products.length,
        totalStockValuationPaise,
        lowStockCount: lowStockProducts.length,
      },
      charts: {
        dailySeries: Object.values(dailyMap),
        categorySales: Object.entries(categorySalesMap).map(([name, val]) => ({
          name,
          value: val / 100,
        })),
        paymentMethods: Object.entries(methodMap).map(([name, value]) => ({ name, value })),
        topProducts: Object.values(productSalesMap)
          .sort((a, b) => b.revenuePaise - a.revenuePaise)
          .slice(0, 6)
          .map((p) => ({ name: p.name, revenue: p.revenuePaise / 100, qty: p.qty })),
        topCustomers: Object.values(custSalesMap)
          .sort((a, b) => b.totalPaise - a.totalPaise)
          .slice(0, 5),
      },
      alerts: {
        lowStockProducts: lowStockProducts.slice(0, 8),
        overdueInvoices: overdueSales.slice(0, 8),
        upcomingDeadlines: upcomingSales.slice(0, 8),
        pendingDeliveries: deliveries.slice(0, 8),
        failedReminders,
        recentTransactions: payments,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getComprehensiveReports(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const fromDate = typeof req.query.fromDate === 'string' && req.query.fromDate ? new Date(req.query.fromDate) : null;
    const toDate = typeof req.query.toDate === 'string' && req.query.toDate ? new Date(req.query.toDate) : null;
    if (toDate) toDate.setHours(23, 59, 59, 999);

    const dateMatch = (field: string) => {
      if (!fromDate && !toDate) return {};
      const range: Record<string, Date> = {};
      if (fromDate) range.$gte = fromDate;
      if (toDate) range.$lte = toDate;
      return { [field]: range };
    };

    const [sales, purchases, expenses, payments, customers, suppliers, products, deliveries, labourers] =
      await Promise.all([
        Sale.find({ status: 'completed', ...dateMatch('invoiceDate') }).sort({ invoiceDate: -1 }).lean(),
        Purchase.find({ status: 'completed', ...dateMatch('purchaseDate') }).sort({ purchaseDate: -1 }).lean(),
        Expense.find(dateMatch('expenseDate')).sort({ expenseDate: -1 }).lean(),
        Payment.find(dateMatch('paymentDate')).sort({ paymentDate: -1 }).lean(),
        Customer.find({ isArchived: false }).lean(),
        Supplier.find({ isArchived: false }).lean(),
        Product.find({ isArchived: false }).lean(),
        Delivery.find().sort({ createdAt: -1 }).lean(),
        Labourer.find().lean(),
      ]);

    const totalRevenuePaise = sales.reduce((sum, s) => sum + s.grandTotalPaise, 0);
    const totalCollectedOnSalesPaise = sales.reduce((sum, s) => sum + s.paidAmountPaise, 0);
    const creditReceivableFromSalesPaise = sales.reduce((sum, s) => sum + s.remainingAmountPaise, 0);
    const totalLabourCollectedPaise = sales.reduce((sum, s) => sum + s.labourTotalPaise, 0);

    let cogsPaise = 0;
    const productBreakdown: Record<string, { productCode: string; productName: string; qty: number; revenuePaise: number; labourPaise: number }> = {};
    for (const s of sales) {
      for (const item of s.items) {
        cogsPaise += Math.round(item.quantity * (item.purchasePricePaise || 0));
        const k = item.productCode;
        if (!productBreakdown[k]) {
          productBreakdown[k] = {
            productCode: item.productCode,
            productName: item.productName,
            qty: 0,
            revenuePaise: 0,
            labourPaise: 0,
          };
        }
        productBreakdown[k].qty += item.quantity;
        productBreakdown[k].revenuePaise += item.lineTotalPaise;
        productBreakdown[k].labourPaise += item.labourChargePaise;
      }
    }

    const totalPurchasesPaise = purchases.reduce((sum, p) => sum + p.grandTotalPaise, 0);
    const totalOperatingExpensesPaise = expenses.reduce((sum, e) => sum + e.amountPaise, 0);
    const actualLabourWagesPaidPaise = expenses
      .filter((e) => e.category === 'Labour' || e.category === 'Loading and unloading')
      .reduce((sum, e) => sum + e.amountPaise, 0);

    const grossProfitPaise = totalRevenuePaise - cogsPaise;
    const netProfitPaise = grossProfitPaise - totalOperatingExpensesPaise;
    const customerOutstandingPaise = customers.reduce((sum, c) => sum + Math.max(0, c.currentBalancePaise), 0);
    const supplierOutstandingPaise = suppliers.reduce((sum, s) => sum + Math.max(0, s.currentBalancePaise), 0);

    const stockValuationPaise = products.reduce(
      (sum, p) => sum + Math.round(Math.max(0, p.currentStock) * p.purchasePricePaise),
      0
    );

    const paymentMethodSummary: Record<string, { count: number; totalPaise: number }> = {};
    for (const pay of payments) {
      if (!paymentMethodSummary[pay.paymentMethod]) {
        paymentMethodSummary[pay.paymentMethod] = { count: 0, totalPaise: 0 };
      }
      paymentMethodSummary[pay.paymentMethod].count += 1;
      paymentMethodSummary[pay.paymentMethod].totalPaise += pay.amountPaise;
    }

    sendOk(res, {
      financial: {
        totalRevenuePaise,
        totalCollectedOnSalesPaise,
        creditReceivableFromSalesPaise,
        cogsPaise,
        grossProfitPaise,
        totalOperatingExpensesPaise,
        netProfitPaise,
        totalPurchasesPaise,
        customerOutstandingPaise,
        supplierOutstandingPaise,
        stockValuationPaise,
      },
      labour: {
        labourCollectedFromCustomersPaise: totalLabourCollectedPaise,
        actualLabourExpensesPaidPaise: actualLabourWagesPaidPaise,
        netLabourMarginPaise: totalLabourCollectedPaise - actualLabourWagesPaidPaise,
        totalWorkerWagesEarnedPaise: labourers.reduce((sum, l) => sum + (l.totalEarnedPaise || 0), 0),
        totalWorkerWagesPaidPaise: labourers.reduce((sum, l) => sum + (l.totalPaidPaise || 0), 0),
        labourPayableToWorkersPaise: labourers.reduce((sum, l) => sum + Math.max(0, l.pendingPayablePaise || 0), 0),
        productWiseLabour: Object.values(productBreakdown),
      },
      salesByProduct: Object.values(productBreakdown).sort((a, b) => b.revenuePaise - a.revenuePaise),
      salesByCustomer: customers.map((c) => {
        const custSales = sales.filter((s) => String(s.customerId) === String(c._id));
        return {
          customerId: c.customerId,
          name: c.name,
          invoiceCount: custSales.length,
          totalPaise: custSales.reduce((sum, s) => sum + s.grandTotalPaise, 0),
          outstandingPaise: c.currentBalancePaise,
        };
      }),
      purchasesBySupplier: suppliers.map((sup) => {
        const supPurchases = purchases.filter((p) => String(p.supplierId) === String(sup._id));
        return {
          supplierId: sup.supplierId,
          name: sup.name,
          purchaseCount: supPurchases.length,
          totalPaise: supPurchases.reduce((sum, p) => sum + p.grandTotalPaise, 0),
          payablePaise: sup.currentBalancePaise,
        };
      }),
      paymentMethods: Object.entries(paymentMethodSummary).map(([method, data]) => ({
        method,
        ...data,
      })),
      deliveryStats: {
        total: deliveries.length,
        delivered: deliveries.filter((d) => d.status === 'Delivered').length,
        partial: deliveries.filter((d) => d.status === 'Partially Delivered').length,
        pending: deliveries.filter((d) => ['Pending', 'Preparing', 'Dispatched'].includes(d.status)).length,
      },
      lowStockProducts: products.filter((p) => p.currentStock <= p.minStockThreshold),
      overdueInvoices: sales.filter((s) => s.paymentStatus === 'Overdue' && s.remainingAmountPaise > 0),
    });
  } catch (err) {
    next(err);
  }
}

export async function globalSearch(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length < 1) {
      sendOk(res, { customers: [], suppliers: [], products: [], sales: [], purchases: [], payments: [] });
      return;
    }

    const rx = new RegExp(escapeRegex(q), 'i');

    const [customers, suppliers, products, sales, purchases, payments] = await Promise.all([
      Customer.find({ isArchived: false, $or: [{ customerId: rx }, { name: rx }, { phone: rx }] }).limit(6).lean(),
      Supplier.find({ isArchived: false, $or: [{ supplierId: rx }, { name: rx }, { phone: rx }] }).limit(6).lean(),
      Product.find({ isArchived: false, $or: [{ productId: rx }, { name: rx }, { category: rx }] }).limit(6).lean(),
      Sale.find({ $or: [{ invoiceNumber: rx }, { customerName: rx }] }).limit(6).lean(),
      Purchase.find({ $or: [{ purchaseId: rx }, { supplierName: rx }] }).limit(6).lean(),
      Payment.find({ $or: [{ transactionId: rx }, { partyName: rx }, { upiReference: rx }] }).limit(6).lean(),
    ]);

    sendOk(res, { customers, suppliers, products, sales, purchases, payments });
  } catch (err) {
    next(err);
  }
}
