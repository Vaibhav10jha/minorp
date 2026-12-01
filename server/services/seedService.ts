import { subDays, addDays } from 'date-fns';
import { Settings } from '../models/Settings';
import { Category } from '../models/Category';
import { Supplier } from '../models/Supplier';
import { Customer } from '../models/Customer';
import { Product } from '../models/Product';
import { ConstructionSite } from '../models/ConstructionSite';
import { Sale } from '../models/Sale';
import { Purchase } from '../models/Purchase';
import { Payment } from '../models/Payment';
import { CustomerLedger } from '../models/CustomerLedger';
import { SupplierLedger } from '../models/SupplierLedger';
import { Expense } from '../models/Expense';
import { Delivery } from '../models/Delivery';
import { Notification } from '../models/Notification';
import { StockMovement } from '../models/StockMovement';
import { User } from '../models/User';
import { Labourer } from '../models/Labourer';
import { LabourLedger } from '../models/LabourLedger';
import { getNextSequence } from '../utils/idGenerator';
import { toPaise } from '../utils/money';

export async function ensureDefaultSettings() {
  let settings = await Settings.findOne();
  if (!settings) {
    settings = await Settings.create({
      shopName: 'MaterialX Building Supplies',
      tagline: 'Steel · Cement · Bricks · Aggregates · Hardware',
      address: 'Plot 14, Industrial Estate, Ring Road, Pune - 411026',
      contactNumber: '+91 98230 11223',
      email: 'billing@materialx.in',
      gstin: '27AABCM1234F1Z5',
      invoicePrefix: 'MX-INV',
      nextInvoiceNumber: 1005,
      currency: 'INR',
      defaultTaxPercent: 18,
      allowNegativeStock: false,
      paymentMethods: ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Credit'],
      lowStockDefaultThreshold: 20,
    });
  }
  return settings;
}

/**
 * Seeds non-credential sample business records when the database is empty
 * so that all MaterialX modules (Dashboard, Inventory, Udhaar, Sites, Deliveries)
 * work out-of-the-box with genuine MongoDB documents.
 */
export async function seedInitialBusinessData(creatorUserId?: string, creatorName = 'System Setup') {
  await ensureDefaultSettings();

  const existingProducts = await Product.countDocuments();
  const existingCustomers = await Customer.countDocuments();
  if (existingProducts > 0 || existingCustomers > 0) {
    await seedInitialLabourersIfEmpty(creatorUserId, creatorName);
    return;
  }

  let actorId = creatorUserId;
  if (!actorId) {
    const anyUser = await User.findOne();
    actorId = anyUser ? String(anyUser._id) : '000000000000000000000001';
  }

  // 1. Categories
  const categories = await Category.insertMany([
    { name: 'Cement', slug: 'cement', description: 'OPC & PPC bagged cement' },
    { name: 'TMT Steel', slug: 'tmt-steel', description: 'Reinforcement bars & binding wire' },
    { name: 'Bricks & Blocks', slug: 'bricks-blocks', description: 'Clay bricks & AAC blocks' },
    { name: 'Sand & Aggregates', slug: 'sand-aggregates', description: 'River sand, M-Sand & crushed stone' },
    { name: 'Paints & Waterproofing', slug: 'paints-waterproofing', description: 'Primers, wall putty & coatings' },
    { name: 'Plumbing & Hardware', slug: 'plumbing-hardware', description: 'PVC pipes, fittings & tools' },
  ]);

  // 2. Suppliers
  const sup1 = await Supplier.create({
    supplierId: 'SUP-1001',
    name: 'Shree Balaji Steel & Cement Distributors',
    phone: '+91 98220 44551',
    email: 'orders@balajisteel.in',
    address: 'MIDC Bhosari, Sector 7, Pune',
    gstin: '27AADCB9012K1Z8',
    openingBalancePaise: 0,
    currentBalancePaise: toPaise(85000),
  });

  const sup2 = await Supplier.create({
    supplierId: 'SUP-1002',
    name: 'Narmada Aggregates & Kilns',
    phone: '+91 97650 88992',
    email: 'dispatch@narmadakilns.in',
    address: 'Chakan Highway Road, Pune',
    gstin: '27AAFCN5432L1Z2',
    openingBalancePaise: 0,
    currentBalancePaise: 0,
  });

  await getNextSequence('supplier', 1003);

  // 3. Products
  const products = await Product.insertMany([
    {
      productId: 'PROD-1001',
      name: 'UltraTech OPC 53 Grade Cement',
      category: 'Cement',
      categoryId: categories[0]._id,
      description: '50 kg high-strength structural cement bag',
      unit: 'Bags',
      purchasePricePaise: toPaise(365),
      sellingPricePaise: toPaise(415),
      taxPercent: 28,
      currentStock: 420,
      minStockThreshold: 80,
      labourRatePaise: toPaise(5),
      supplierId: sup1._id,
      supplierName: sup1.name,
      totalSoldQty: 260,
      lastSoldAt: subDays(new Date(), 1),
    },
    {
      productId: 'PROD-1002',
      name: 'Tata Tiscon Fe 550D TMT Bar (12mm)',
      category: 'TMT Steel',
      categoryId: categories[1]._id,
      description: 'Earthquake-resistant TMT rebar',
      unit: 'Metric tons',
      purchasePricePaise: toPaise(58500),
      sellingPricePaise: toPaise(63000),
      taxPercent: 18,
      currentStock: 14.5,
      minStockThreshold: 5,
      labourRatePaise: toPaise(100),
      supplierId: sup1._id,
      supplierName: sup1.name,
      totalSoldQty: 8.5,
      lastSoldAt: subDays(new Date(), 2),
    },
    {
      productId: 'PROD-1003',
      name: 'First-Class Red Clay Bricks',
      category: 'Bricks & Blocks',
      categoryId: categories[2]._id,
      description: 'Kiln-fired solid clay masonry bricks',
      unit: 'Pieces',
      purchasePricePaise: toPaise(6.5),
      sellingPricePaise: toPaise(8.5),
      taxPercent: 12,
      currentStock: 6500,
      minStockThreshold: 2000,
      labourRatePaise: toPaise(0.5),
      supplierId: sup2._id,
      supplierName: sup2.name,
      totalSoldQty: 4000,
      lastSoldAt: subDays(new Date(), 1),
    },
    {
      productId: 'PROD-1004',
      name: 'Washed River Sand (Fine Plaster)',
      category: 'Sand & Aggregates',
      categoryId: categories[3]._id,
      description: 'Clean screened plastering sand',
      unit: 'Cubic feet',
      purchasePricePaise: toPaise(52),
      sellingPricePaise: toPaise(68),
      taxPercent: 5,
      currentStock: 180,
      minStockThreshold: 250, // Low stock trigger!
      labourRatePaise: toPaise(2),
      supplierId: sup2._id,
      supplierName: sup2.name,
      totalSoldQty: 550,
      lastSoldAt: new Date(),
    },
    {
      productId: 'PROD-1005',
      name: 'Birla White WallCare Putty (40kg)',
      category: 'Paints & Waterproofing',
      categoryId: categories[4]._id,
      description: 'Water-resistant white cement base wall putty',
      unit: 'Bags',
      purchasePricePaise: toPaise(710),
      sellingPricePaise: toPaise(840),
      taxPercent: 18,
      currentStock: 24,
      minStockThreshold: 30, // Low stock trigger!
      labourRatePaise: toPaise(6),
      supplierId: sup1._id,
      supplierName: sup1.name,
      totalSoldQty: 45,
      lastSoldAt: subDays(new Date(), 3),
    },
    {
      productId: 'PROD-1006',
      name: 'Finolex CPVC Heavy Pipe (1 inch, 3m)',
      category: 'Plumbing & Hardware',
      categoryId: categories[5]._id,
      description: 'Hot & cold water plumbing pipe',
      unit: 'Pieces',
      purchasePricePaise: toPaise(245),
      sellingPricePaise: toPaise(310),
      taxPercent: 18,
      currentStock: 140,
      minStockThreshold: 25,
      labourRatePaise: toPaise(1),
      supplierId: sup1._id,
      supplierName: sup1.name,
      totalSoldQty: 30,
      lastSoldAt: subDays(new Date(), 12),
    },
  ]);

  await getNextSequence('product', 1007);

  // 4. Customers
  const cust1 = await Customer.create({
    customerId: 'CUST-1001',
    name: 'Sharma Builders & Developers',
    phone: '+91 98231 55400',
    whatsappNumber: '+91 98231 55400',
    email: 'accounts@sharmabuilders.in',
    address: 'Baner High Street, Pune',
    gstin: '27AABCS4321D1Z9',
    openingBalancePaise: 0,
    currentBalancePaise: toPaise(68400),
    creditLimitPaise: toPaise(500000),
    notes: 'Priority contractor account — 15 day credit cycle',
    whatsappConsent: true,
    whatsappOptOut: false,
  });

  const cust2 = await Customer.create({
    customerId: 'CUST-1002',
    name: 'Patel Civil Contractors',
    phone: '+91 99224 77810',
    whatsappNumber: '+91 99224 77810',
    email: 'ramesh.patel@patelinfra.in',
    address: 'Wakad Bridge Road, Pimpri-Chinchwad',
    gstin: '27AAECP7654M1Z1',
    openingBalancePaise: 0,
    currentBalancePaise: toPaise(32500),
    creditLimitPaise: toPaise(250000),
    notes: 'Prefers morning dispatches before 10 AM',
    whatsappConsent: true,
    whatsappOptOut: false,
  });

  const cust3 = await Customer.create({
    customerId: 'CUST-1003',
    name: 'Deshmukh Home Renovations',
    phone: '+91 94220 33119',
    whatsappNumber: '+91 94220 33119',
    address: 'Kothrud Depot Lane, Pune',
    openingBalancePaise: 0,
    currentBalancePaise: 0,
    creditLimitPaise: toPaise(100000),
    whatsappConsent: true,
    whatsappOptOut: false,
  });

  await getNextSequence('customer', 1004);

  // 5. Construction Sites
  const site1 = await ConstructionSite.create({
    siteId: 'SITE-1001',
    siteName: 'Site A – Baner Residency Tower',
    customerId: cust1._id,
    customerCode: cust1.customerId,
    customerName: cust1.name,
    address: 'Survey 42, Baner Pashan Link Road, Pune',
    contactPerson: 'Vikram Sharma (Site Engineer)',
    phone: '+91 98231 55409',
    notes: 'Tower B slab casting phase',
  });

  const site2 = await ConstructionSite.create({
    siteId: 'SITE-1002',
    siteName: 'Site B – Hinjewadi Commercial Annex',
    customerId: cust1._id,
    customerCode: cust1.customerId,
    customerName: cust1.name,
    address: 'Phase 2 IT Park Road, Hinjewadi',
    contactPerson: 'Manoj Kulkarni',
    phone: '+91 98500 11882',
  });

  const site3 = await ConstructionSite.create({
    siteId: 'SITE-1003',
    siteName: 'Wakad Villa #14',
    customerId: cust2._id,
    customerCode: cust2.customerId,
    customerName: cust2.name,
    address: 'Plot 14, Emerald Meadows, Wakad',
    contactPerson: 'Ramesh Patel',
    phone: '+91 99224 77810',
  });

  await getNextSequence('site', 1004);

  // 6. Purchases
  await Purchase.create({
    purchaseId: 'PUR-1001',
    supplierInvoiceNumber: 'BAL/26-27/892',
    supplierId: sup1._id,
    supplierCode: sup1.supplierId,
    supplierName: sup1.name,
    purchaseDate: subDays(new Date(), 10),
    items: [
      {
        productId: products[0]._id,
        productCode: products[0].productId,
        productName: products[0].name,
        unit: 'Bags',
        quantity: 300,
        purchasePricePaise: toPaise(365),
        discountPercent: 0,
        discountPaise: 0,
        taxPercent: 28,
        taxPaise: toPaise(30660),
        lineTotalPaise: toPaise(140160),
      },
    ],
    subtotalPaise: toPaise(109500),
    discountTotalPaise: 0,
    taxTotalPaise: toPaise(30660),
    grandTotalPaise: toPaise(140160),
    paidAmountPaise: toPaise(55160),
    remainingAmountPaise: toPaise(85000),
    paymentStatus: 'Partially Paid',
    paymentMethod: 'Bank Transfer',
    createdBy: actorId,
    createdByName: creatorName,
  });

  await SupplierLedger.create({
    supplierId: sup1._id,
    supplierCode: sup1.supplierId,
    supplierName: sup1.name,
    entryDate: subDays(new Date(), 10),
    entryType: 'purchase',
    referenceId: 'PUR-1001',
    description: 'Purchase PUR-1001 (300 Bags Cement)',
    debitPaise: toPaise(55160),
    creditPaise: toPaise(140160),
    balanceAfterPaise: toPaise(85000),
    paymentMethod: 'Bank Transfer',
  });

  await getNextSequence('purchase', 1002);

  // 7. Sales Invoices (including Paid, Partially Paid & Overdue)
  const sale1 = await Sale.create({
    invoiceNumber: 'MX-INV-1001',
    customerId: cust1._id,
    customerCode: cust1.customerId,
    customerName: cust1.name,
    customerPhone: cust1.phone,
    customerWhatsapp: cust1.whatsappNumber,
    siteId: site1._id,
    siteName: site1.siteName,
    invoiceDate: subDays(new Date(), 14),
    dueDate: subDays(new Date(), 4), // Overdue by 4 days!
    items: [
      {
        productId: products[0]._id,
        productCode: products[0].productId,
        productName: products[0].name,
        unit: 'Bags',
        quantity: 120,
        unitPricePaise: toPaise(415),
        purchasePricePaise: toPaise(365),
        discountPercent: 0,
        discountPaise: 0,
        taxPercent: 28,
        taxPaise: toPaise(13944),
        labourRatePaise: toPaise(5),
        labourChargePaise: toPaise(600),
        labourOverridden: false,
        lineTotalPaise: toPaise(64344),
      },
      {
        productId: products[2]._id,
        productCode: products[2].productId,
        productName: products[2].name,
        unit: 'Pieces',
        quantity: 1000,
        unitPricePaise: toPaise(8.5),
        purchasePricePaise: toPaise(6.5),
        discountPercent: 0,
        discountPaise: 0,
        taxPercent: 12,
        taxPaise: toPaise(1020),
        labourRatePaise: toPaise(0.5),
        labourChargePaise: toPaise(500),
        labourOverridden: false,
        lineTotalPaise: toPaise(10020),
      },
    ],
    subtotalPaise: toPaise(58300),
    discountTotalPaise: 0,
    taxTotalPaise: toPaise(14964),
    labourTotalPaise: toPaise(1100),
    grandTotalPaise: toPaise(74364),
    paidAmountPaise: toPaise(30000),
    remainingAmountPaise: toPaise(44364),
    paymentMethod: 'Credit',
    paymentStatus: 'Overdue',
    isCreditSale: true,
    notes: 'Delivered to Baner Residency Tower',
    status: 'completed',
    createdBy: actorId,
    createdByName: creatorName,
  });

  const sale2 = await Sale.create({
    invoiceNumber: 'MX-INV-1002',
    customerId: cust1._id,
    customerCode: cust1.customerId,
    customerName: cust1.name,
    customerPhone: cust1.phone,
    customerWhatsapp: cust1.whatsappNumber,
    siteId: site2._id,
    siteName: site2.siteName,
    invoiceDate: subDays(new Date(), 3),
    dueDate: addDays(new Date(), 7), // Upcoming deadline
    items: [
      {
        productId: products[3]._id,
        productCode: products[3].productId,
        productName: products[3].name,
        unit: 'Cubic feet',
        quantity: 320,
        unitPricePaise: toPaise(68),
        purchasePricePaise: toPaise(52),
        discountPercent: 0,
        discountPaise: 0,
        taxPercent: 5,
        taxPaise: toPaise(1088),
        labourRatePaise: toPaise(2),
        labourChargePaise: toPaise(640),
        labourOverridden: false,
        lineTotalPaise: toPaise(23488),
      },
    ],
    subtotalPaise: toPaise(21760),
    discountTotalPaise: 0,
    taxTotalPaise: toPaise(1088),
    labourTotalPaise: toPaise(640),
    grandTotalPaise: toPaise(24036),
    paidAmountPaise: 0,
    remainingAmountPaise: toPaise(24036),
    paymentMethod: 'Credit',
    paymentStatus: 'Unpaid',
    isCreditSale: true,
    status: 'completed',
    createdBy: actorId,
    createdByName: creatorName,
  });

  await Sale.create({
    invoiceNumber: 'MX-INV-1003',
    customerId: cust2._id,
    customerCode: cust2.customerId,
    customerName: cust2.name,
    customerPhone: cust2.phone,
    customerWhatsapp: cust2.whatsappNumber,
    siteId: site3._id,
    siteName: site3.siteName,
    invoiceDate: subDays(new Date(), 8),
    dueDate: subDays(new Date(), 2),
    items: [
      {
        productId: products[0]._id,
        productCode: products[0].productId,
        productName: products[0].name,
        unit: 'Bags',
        quantity: 80,
        unitPricePaise: toPaise(415),
        purchasePricePaise: toPaise(365),
        discountPercent: 0,
        discountPaise: 0,
        taxPercent: 28,
        taxPaise: toPaise(9296),
        labourRatePaise: toPaise(5),
        labourChargePaise: toPaise(400),
        labourOverridden: false,
        lineTotalPaise: toPaise(42896),
      },
    ],
    subtotalPaise: toPaise(33200),
    discountTotalPaise: 0,
    taxTotalPaise: toPaise(9296),
    labourTotalPaise: toPaise(400),
    grandTotalPaise: toPaise(42896),
    paidAmountPaise: toPaise(10396),
    remainingAmountPaise: toPaise(32500),
    paymentMethod: 'Credit',
    paymentStatus: 'Overdue',
    isCreditSale: true,
    status: 'completed',
    createdBy: actorId,
    createdByName: creatorName,
  });

  await Sale.create({
    invoiceNumber: 'MX-INV-1004',
    customerId: cust3._id,
    customerCode: cust3.customerId,
    customerName: cust3.name,
    customerPhone: cust3.phone,
    customerWhatsapp: cust3.whatsappNumber,
    invoiceDate: new Date(),
    items: [
      {
        productId: products[4]._id,
        productCode: products[4].productId,
        productName: products[4].name,
        unit: 'Bags',
        quantity: 20,
        unitPricePaise: toPaise(840),
        purchasePricePaise: toPaise(710),
        discountPercent: 5,
        discountPaise: toPaise(840),
        taxPercent: 18,
        taxPaise: toPaise(2872.8),
        labourRatePaise: toPaise(6),
        labourChargePaise: toPaise(120),
        labourOverridden: false,
        lineTotalPaise: toPaise(18952.8),
      },
    ],
    subtotalPaise: toPaise(16800),
    discountTotalPaise: toPaise(840),
    taxTotalPaise: toPaise(2872.8),
    labourTotalPaise: toPaise(120),
    grandTotalPaise: toPaise(18952.8),
    paidAmountPaise: toPaise(18952.8),
    remainingAmountPaise: 0,
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    isCreditSale: false,
    status: 'completed',
    createdBy: actorId,
    createdByName: creatorName,
  });

  // 8. Customer Ledger & Payments
  await Payment.create([
    {
      transactionId: 'PAY-1001',
      partyType: 'customer',
      customerId: cust1._id,
      partyCode: cust1.customerId,
      partyName: cust1.name,
      saleId: sale1._id,
      invoiceNumber: sale1.invoiceNumber,
      siteId: site1._id,
      siteName: site1.siteName,
      amountPaise: toPaise(30000),
      paymentMethod: 'UPI',
      upiReference: 'UTR432109887112',
      paymentDate: subDays(new Date(), 12),
      recordedBy: actorId,
      recordedByName: creatorName,
    },
    {
      transactionId: 'PAY-1002',
      partyType: 'customer',
      customerId: cust3._id,
      partyCode: cust3.customerId,
      partyName: cust3.name,
      invoiceNumber: 'MX-INV-1004',
      amountPaise: toPaise(18952.8),
      paymentMethod: 'UPI',
      upiReference: 'UTR998877665544',
      paymentDate: new Date(),
      recordedBy: actorId,
      recordedByName: creatorName,
    },
  ]);
  await getNextSequence('payment', 1003);

  await CustomerLedger.create([
    {
      customerId: cust1._id,
      customerCode: cust1.customerId,
      customerName: cust1.name,
      siteId: site1._id,
      siteName: site1.siteName,
      entryDate: subDays(new Date(), 14),
      entryType: 'credit_sale',
      referenceId: 'MX-INV-1001',
      description: 'Credit Invoice MX-INV-1001',
      debitPaise: toPaise(74364),
      creditPaise: 0,
      balanceAfterPaise: toPaise(74364),
    },
    {
      customerId: cust1._id,
      customerCode: cust1.customerId,
      customerName: cust1.name,
      siteId: site1._id,
      siteName: site1.siteName,
      entryDate: subDays(new Date(), 12),
      entryType: 'upi_payment',
      referenceId: 'PAY-1001',
      description: 'Partial UPI payment for MX-INV-1001',
      debitPaise: 0,
      creditPaise: toPaise(30000),
      balanceAfterPaise: toPaise(44364),
      paymentMethod: 'UPI',
      upiReference: 'UTR432109887112',
    },
    {
      customerId: cust1._id,
      customerCode: cust1.customerId,
      customerName: cust1.name,
      siteId: site2._id,
      siteName: site2.siteName,
      entryDate: subDays(new Date(), 3),
      entryType: 'credit_sale',
      referenceId: 'MX-INV-1002',
      description: 'Credit Invoice MX-INV-1002',
      debitPaise: toPaise(24036),
      creditPaise: 0,
      balanceAfterPaise: toPaise(68400),
    },
    {
      customerId: cust2._id,
      customerCode: cust2.customerId,
      customerName: cust2.name,
      siteId: site3._id,
      siteName: site3.siteName,
      entryDate: subDays(new Date(), 8),
      entryType: 'credit_sale',
      referenceId: 'MX-INV-1003',
      description: 'Credit Invoice MX-INV-1003',
      debitPaise: toPaise(42896),
      creditPaise: 0,
      balanceAfterPaise: toPaise(42896),
    },
    {
      customerId: cust2._id,
      customerCode: cust2.customerId,
      customerName: cust2.name,
      siteId: site3._id,
      siteName: site3.siteName,
      entryDate: subDays(new Date(), 7),
      entryType: 'cash_payment',
      referenceId: 'PAY-1000',
      description: 'Advance Cash payment for MX-INV-1003',
      debitPaise: 0,
      creditPaise: toPaise(10396),
      balanceAfterPaise: toPaise(32500),
      paymentMethod: 'Cash',
    },
  ]);

  // 9. Expenses
  await Expense.create([
    {
      expenseId: 'EXP-1001',
      category: 'Labour',
      description: 'Daily yard loaders wages (4 workers)',
      amountPaise: toPaise(2400),
      expenseDate: subDays(new Date(), 1),
      paymentMethod: 'Cash',
      recordedBy: actorId,
      recordedByName: creatorName,
    },
    {
      expenseId: 'EXP-1002',
      category: 'Fuel',
      description: 'Diesel for Ashok Leyland Dost delivery tempo',
      amountPaise: toPaise(3200),
      expenseDate: subDays(new Date(), 2),
      paymentMethod: 'UPI',
      recordedBy: actorId,
      recordedByName: creatorName,
    },
    {
      expenseId: 'EXP-1003',
      category: 'Rent',
      description: 'Warehouse & yard monthly lease',
      amountPaise: toPaise(28000),
      expenseDate: subDays(new Date(), 5),
      paymentMethod: 'Bank Transfer',
      recordedBy: actorId,
      recordedByName: creatorName,
    },
  ]);
  await getNextSequence('expense', 1004);

  // 10. Deliveries (including Partially Delivered!)
  await Delivery.create({
    deliveryId: 'DEL-1001',
    challanNumber: 'DC-2026-1001',
    customerId: cust1._id,
    customerCode: cust1.customerId,
    customerName: cust1.name,
    customerPhone: cust1.phone,
    saleId: sale1._id,
    invoiceNumber: sale1.invoiceNumber,
    siteId: site1._id,
    siteName: site1.siteName,
    deliveryAddress: site1.address,
    vehicleNumber: 'MH-12-PQ-4490',
    driverName: 'Suresh Jadhav',
    driverPhone: '+91 98230 99001',
    dispatchDate: subDays(new Date(), 13),
    status: 'Partially Delivered',
    items: [
      {
        productId: products[0]._id,
        productCode: products[0].productId,
        productName: products[0].name,
        unit: 'Bags',
        orderedQty: 120,
        deliveredQty: 120,
        pendingQty: 0,
      },
      {
        productId: products[2]._id,
        productCode: products[2].productId,
        productName: products[2].name,
        unit: 'Pieces',
        orderedQty: 1000,
        deliveredQty: 600,
        pendingQty: 400,
      },
    ],
    history: [
      {
        date: subDays(new Date(), 13),
        status: 'Partially Delivered',
        itemsDelivered: [
          { productName: products[0].name, quantity: 120, unit: 'Bags' },
          { productName: products[2].name, quantity: 600, unit: 'Pieces' },
        ],
        vehicleNumber: 'MH-12-PQ-4490',
        driverName: 'Suresh Jadhav',
        notes: 'Remaining 400 bricks scheduled for second trip.',
      },
    ],
    createdBy: actorId,
  });
  await getNextSequence('delivery', 1002);

  // 11. Stock Movements & Notifications
  await StockMovement.create([
    {
      productId: products[0]._id,
      productCode: products[0].productId,
      productName: products[0].name,
      unit: 'Bags',
      movementType: 'purchase',
      quantityDelta: 300,
      previousStock: 240,
      newStock: 540,
      referenceType: 'Purchase',
      referenceId: 'PUR-1001',
      performedByName: creatorName,
    },
    {
      productId: products[0]._id,
      productCode: products[0].productId,
      productName: products[0].name,
      unit: 'Bags',
      movementType: 'sale',
      quantityDelta: -120,
      previousStock: 540,
      newStock: 420,
      referenceType: 'Sale',
      referenceId: 'MX-INV-1001',
      performedByName: creatorName,
    },
  ]);

  await Notification.create([
    {
      type: 'low_inventory',
      title: 'Low Stock Alert: Washed River Sand',
      message: 'Washed River Sand (PROD-1004) has 180 Cubic feet remaining (threshold: 250).',
      referenceId: 'PROD-1004',
      link: '/inventory',
    },
    {
      type: 'overdue_payment',
      title: 'Overdue Udhaar: Sharma Builders',
      message: 'Invoice MX-INV-1001 has ₹44,364.00 overdue by 4 days.',
      referenceId: 'MX-INV-1001',
      link: '/overdue',
    },
    {
      type: 'pending_delivery',
      title: 'Partial Delivery Pending: DC-2026-1001',
      message: '400 Pieces of First-Class Red Clay Bricks pending for Baner Residency Tower.',
      referenceId: 'DEL-1001',
      link: '/deliveries',
    },
  ]);

  await seedInitialLabourersIfEmpty(actorId, creatorName);

  console.log('[MaterialX Seed] Initial building material shop data seeded successfully.');
}

async function seedInitialLabourersIfEmpty(actorId?: string, creatorName = 'System Setup') {
  const existingLabourers = await Labourer.countDocuments();
  const existingLedger = await LabourLedger.countDocuments();
  if (existingLabourers > 0 || existingLedger > 0) {
    return;
  }

  // Only seed if seeded invoices exist (or new shop setup) so test DBs without seed aren't surprised
  const existingSales = await Sale.find({ invoiceNumber: { $in: ['MX-INV-1001', 'MX-INV-1002', 'MX-INV-1003', 'MX-INV-1004'] } });
  if (existingSales.length === 0) {
    return;
  }

  const [lab1, lab2, lab3, lab4] = await Labourer.insertMany([
    {
      labourerId: 'LAB-1001',
      name: 'Raju Yadav',
      phone: '+91 98234 11001',
      role: 'Senior Loader / Cement & Bricks',
      dailyWagePaise: toPaise(600),
      notes: 'Lead hamal for cement bags and brick unloading',
      isActive: true,
    },
    {
      labourerId: 'LAB-1002',
      name: 'Mohan Kamble',
      phone: '+91 98234 11002',
      role: 'Loader / Sand & Aggregates',
      dailyWagePaise: toPaise(550),
      notes: 'Handles river sand, crusher dust and brick loading',
      isActive: true,
    },
    {
      labourerId: 'LAB-1003',
      name: 'Santosh Shinde',
      phone: '+91 98234 11003',
      role: 'TMT Steel & Pipe Handler',
      dailyWagePaise: toPaise(650),
      notes: 'Specialist for TMT rebar bundles and CPVC pipes',
      isActive: true,
    },
    {
      labourerId: 'LAB-1004',
      name: 'Ganesh Pawar',
      phone: '+91 98234 11004',
      role: 'Tempo Helper / Site Unloading',
      dailyWagePaise: toPaise(500),
      notes: 'Accompanies delivery tempos for site unloading',
      isActive: true,
    },
  ]);

  await getNextSequence('labourer', 1005);

  const saleByInv = new Map(existingSales.map((s) => [s.invoiceNumber, s]));
  const ledgerDocs: any[] = [];

  const balances: Record<string, { earned: number; paid: number; jobs: number }> = {
    [String(lab1._id)]: { earned: 0, paid: 0, jobs: 0 },
    [String(lab2._id)]: { earned: 0, paid: 0, jobs: 0 },
    [String(lab3._id)]: { earned: 0, paid: 0, jobs: 0 },
    [String(lab4._id)]: { earned: 0, paid: 0, jobs: 0 },
  };

  let seq = 1001;
  const assignJob = async (
    invNo: string,
    workers: { doc: any; wageRupees: number; note: string }[]
  ) => {
    const sale = saleByInv.get(invNo);
    if (!sale) return;

    const itemsSummary = sale.items
      .map((i: any) => `${i.quantity} ${i.unit} ${i.productName}`)
      .join(', ')
      .slice(0, 200);

    sale.labourAssignments = workers.map((w) => ({
      labourerId: w.doc._id,
      labourerCode: w.doc.labourerId,
      labourerName: w.doc.name,
      wagePaise: toPaise(w.wageRupees),
      notes: w.note,
    }));
    sale.labourWageTotalPaise = workers.reduce((sum, w) => sum + toPaise(w.wageRupees), 0);
    await sale.save();

    for (const w of workers) {
      const idStr = String(w.doc._id);
      const wageP = toPaise(w.wageRupees);
      balances[idStr].earned += wageP;
      balances[idStr].jobs += 1;

      ledgerDocs.push({
        entryId: `LWRK-${seq++}`,
        labourerId: w.doc._id,
        labourerCode: w.doc.labourerId,
        labourerName: w.doc.name,
        entryType: 'work_earned',
        saleId: sale._id,
        invoiceNumber: sale.invoiceNumber,
        customerName: sale.customerName,
        siteName: sale.siteName,
        itemsSummary,
        earnedPaise: wageP,
        paidPaise: 0,
        balanceAfterPaise: balances[idStr].earned - balances[idStr].paid,
        description: `Shifting goods for ${sale.invoiceNumber} (${sale.customerName})`,
        entryDate: sale.invoiceDate,
        recordedBy: actorId,
        recordedByName: creatorName,
      });
    }
  };

  await assignJob('MX-INV-1001', [
    { doc: lab1, wageRupees: 600, note: 'Loaded 120 bags cement & 500 bricks' },
    { doc: lab2, wageRupees: 500, note: 'Loaded 500 clay bricks' },
  ]);
  await assignJob('MX-INV-1002', [
    { doc: lab2, wageRupees: 640, note: 'Loaded 320 cu.ft river sand' },
  ]);
  await assignJob('MX-INV-1003', [
    { doc: lab1, wageRupees: 400, note: 'Loaded 80 bags UltraTech cement' },
  ]);
  await assignJob('MX-INV-1004', [
    { doc: lab4, wageRupees: 120, note: 'Loaded 20 bags WallCare putty' },
  ]);

  // Sample partial payout made to Raju Yadav so owner sees both paid & pending payable
  const lab1Id = String(lab1._id);
  const payout1 = toPaise(500);
  balances[lab1Id].paid += payout1;
  ledgerDocs.push({
    entryId: `LPAY-${seq++}`,
    labourerId: lab1._id,
    labourerCode: lab1.labourerId,
    labourerName: lab1.name,
    entryType: 'payout',
    earnedPaise: 0,
    paidPaise: payout1,
    balanceAfterPaise: balances[lab1Id].earned - balances[lab1Id].paid,
    paymentMethod: 'Cash',
    expenseId: 'EXP-1001',
    description: 'Advance cash wage payout',
    entryDate: subDays(new Date(), 1),
    recordedBy: actorId,
    recordedByName: creatorName,
  });

  await LabourLedger.insertMany(ledgerDocs);
  await getNextSequence('labour_ledger', seq);

  for (const lab of [lab1, lab2, lab3, lab4]) {
    const b = balances[String(lab._id)];
    lab.totalJobsCount = b.jobs;
    lab.totalEarnedPaise = b.earned;
    lab.totalPaidPaise = b.paid;
    lab.pendingPayablePaise = b.earned - b.paid;
    await lab.save();
  }
}
