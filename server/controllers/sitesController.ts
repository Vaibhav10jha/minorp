import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { ConstructionSite } from '../models/ConstructionSite';
import { Customer } from '../models/Customer';
import { Sale } from '../models/Sale';
import { Payment } from '../models/Payment';
import { Delivery } from '../models/Delivery';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { escapeRegex } from '../utils/regex';

const siteSchema = z.object({
  siteName: z.string().min(2).max(140),
  customerId: z.string().min(1),
  address: z.string().min(2).max(300),
  contactPerson: z.string().max(100).optional(),
  phone: z.string().max(25).optional(),
  notes: z.string().max(400).optional(),
});

export async function listSites(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const customerId = typeof req.query.customerId === 'string' ? req.query.customerId : '';

    const query: Record<string, any> = {};
    if (customerId) query.customerId = customerId;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ siteId: rx }, { siteName: rx }, { customerName: rx }, { address: rx }];
    }

    const [sites, sales, payments, deliveries] = await Promise.all([
      ConstructionSite.find(query).sort({ createdAt: -1 }).lean(),
      Sale.find({ status: 'completed', siteId: { $exists: true, $ne: null } }).lean(),
      Payment.find({ siteId: { $exists: true, $ne: null } }).lean(),
      Delivery.find({ siteId: { $exists: true, $ne: null } }).lean(),
    ]);

    const enriched = sites.map((site) => {
      const siteSales = sales.filter((s) => String(s.siteId) === String(site._id));
      const sitePayments = payments.filter((p) => String(p.siteId) === String(site._id));
      const siteDeliveries = deliveries.filter((d) => String(d.siteId) === String(site._id));

      const totalPurchasesPaise = siteSales.reduce((sum, s) => sum + s.grandTotalPaise, 0);
      const totalPaidPaise = siteSales.reduce((sum, s) => sum + s.paidAmountPaise, 0);
      const outstandingBalancePaise = siteSales.reduce((sum, s) => sum + s.remainingAmountPaise, 0);

      return {
        ...site,
        invoiceCount: siteSales.length,
        paymentCount: sitePayments.length,
        deliveryCount: siteDeliveries.length,
        totalPurchasesPaise,
        totalPaidPaise,
        outstandingBalancePaise,
      };
    });

    sendOk(res, enriched);
  } catch (err) {
    next(err);
  }
}

export async function createSite(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = siteSchema.parse(req.body);
    const customer = await Customer.findById(input.customerId);
    if (!customer) throw new AppError('Customer not found', 404);

    const siteId = await generateBusinessId('SITE', 'site', 4, 1001);
    const site = await ConstructionSite.create({
      siteId,
      siteName: input.siteName.trim(),
      customerId: customer._id,
      customerCode: customer.customerId,
      customerName: customer.name,
      address: input.address.trim(),
      contactPerson: input.contactPerson?.trim() || '',
      phone: input.phone?.trim() || customer.phone,
      notes: input.notes?.trim() || '',
    });

    sendCreated(res, site, 'Construction site created');
  } catch (err) {
    next(err);
  }
}

export async function updateSite(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = siteSchema.partial().parse(req.body);
    const site = await ConstructionSite.findById(req.params.id);
    if (!site) throw new AppError('Construction site not found', 404);

    if (input.siteName !== undefined) site.siteName = input.siteName.trim();
    if (input.address !== undefined) site.address = input.address.trim();
    if (input.contactPerson !== undefined) site.contactPerson = input.contactPerson.trim();
    if (input.phone !== undefined) site.phone = input.phone.trim();
    if (input.notes !== undefined) site.notes = input.notes.trim();

    await site.save();
    sendOk(res, site, 'Construction site updated');
  } catch (err) {
    next(err);
  }
}
