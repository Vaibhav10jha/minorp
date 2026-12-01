import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Delivery, DeliveryStatus } from '../models/Delivery';
import { Customer } from '../models/Customer';
import { Sale } from '../models/Sale';
import { Product } from '../models/Product';
import { ConstructionSite } from '../models/ConstructionSite';
import { Notification } from '../models/Notification';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { escapeRegex } from '../utils/regex';

const createDeliverySchema = z.object({
  customerId: z.string().min(1),
  saleId: z.string().optional().or(z.literal('')),
  siteId: z.string().optional().or(z.literal('')),
  deliveryAddress: z.string().min(3).max(300),
  vehicleNumber: z.string().max(40).optional(),
  driverName: z.string().max(80).optional(),
  driverPhone: z.string().max(25).optional(),
  dispatchDate: z.string().optional(),
  status: z.enum(['Pending', 'Preparing', 'Dispatched', 'Partially Delivered', 'Delivered', 'Cancelled']).optional(),
  notes: z.string().max(400).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        orderedQty: z.number().positive(),
        deliveredQty: z.number().min(0).optional(),
      })
    )
    .min(1),
});

export async function listDeliveries(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const query: Record<string, any> = {};
    if (status && status !== 'all') query.status = status;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { deliveryId: rx },
        { challanNumber: rx },
        { customerName: rx },
        { invoiceNumber: rx },
        { vehicleNumber: rx },
      ];
    }

    const [items, total] = await Promise.all([
      Delivery.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Delivery.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function createDelivery(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = createDeliverySchema.parse(req.body);
    const customer = await Customer.findById(input.customerId);
    if (!customer) throw new AppError('Customer not found', 404);

    let saleDoc = null;
    if (input.saleId) {
      saleDoc = await Sale.findById(input.saleId);
    }
    let siteDoc = null;
    if (input.siteId) {
      siteDoc = await ConstructionSite.findById(input.siteId);
    }

    const deliveryId = await generateBusinessId('DEL', 'delivery', 4, 1001);
    const challanSeq = deliveryId.replace('DEL-', '');
    const challanNumber = `DC-${new Date().getFullYear()}-${challanSeq}`;

    const builtItems = [];
    let allDelivered = true;
    let anyDelivered = false;

    for (const item of input.items) {
      const product = await Product.findById(item.productId);
      if (!product) throw new AppError('Product not found', 404);

      const delivered = Math.min(item.orderedQty, item.deliveredQty || 0);
      const pending = Number((item.orderedQty - delivered).toFixed(3));
      if (pending > 0) allDelivered = false;
      if (delivered > 0) anyDelivered = true;

      builtItems.push({
        productId: product._id,
        productCode: product.productId,
        productName: product.name,
        unit: product.unit,
        orderedQty: item.orderedQty,
        deliveredQty: delivered,
        pendingQty: pending,
      });
    }

    let finalStatus: DeliveryStatus = input.status || 'Pending';
    if (allDelivered) finalStatus = 'Delivered';
    else if (anyDelivered && finalStatus !== 'Cancelled') finalStatus = 'Partially Delivered';

    const delivery = await Delivery.create({
      deliveryId,
      challanNumber,
      customerId: customer._id,
      customerCode: customer.customerId,
      customerName: customer.name,
      customerPhone: customer.phone,
      saleId: saleDoc ? saleDoc._id : undefined,
      invoiceNumber: saleDoc ? saleDoc.invoiceNumber : undefined,
      siteId: siteDoc ? siteDoc._id : undefined,
      siteName: siteDoc ? siteDoc.siteName : undefined,
      deliveryAddress: input.deliveryAddress.trim(),
      vehicleNumber: input.vehicleNumber?.trim() || '',
      driverName: input.driverName?.trim() || '',
      driverPhone: input.driverPhone?.trim() || '',
      dispatchDate: input.dispatchDate ? new Date(input.dispatchDate) : new Date(),
      status: finalStatus,
      items: builtItems,
      history: [
        {
          date: new Date(),
          status: finalStatus,
          itemsDelivered: builtItems
            .filter((i) => i.deliveredQty > 0)
            .map((i) => ({ productName: i.productName, quantity: i.deliveredQty, unit: i.unit })),
          vehicleNumber: input.vehicleNumber?.trim(),
          driverName: input.driverName?.trim(),
          notes: input.notes?.trim() || 'Delivery challan created',
        },
      ],
      notes: input.notes?.trim() || '',
      createdBy: req.user!.id,
    });

    if (finalStatus !== 'Delivered' && finalStatus !== 'Cancelled') {
      await Notification.create({
        type: 'pending_delivery',
        title: `Delivery Scheduled: ${challanNumber}`,
        message: `${customer.name} · ${builtItems.length} item(s) · Status: ${finalStatus}`,
        referenceId: deliveryId,
        link: '/deliveries',
      });
    }

    sendCreated(res, delivery, 'Delivery challan created');
  } catch (err) {
    next(err);
  }
}

export async function recordPartialDelivery(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      status: z.enum(['Pending', 'Preparing', 'Dispatched', 'Partially Delivered', 'Delivered', 'Cancelled']).optional(),
      vehicleNumber: z.string().max(40).optional(),
      driverName: z.string().max(80).optional(),
      notes: z.string().max(300).optional(),
      deliveries: z
        .array(
          z.object({
            productId: z.string().min(1),
            deliverNowQty: z.number().min(0),
          })
        )
        .optional(),
    });

    const input = schema.parse(req.body);
    const delivery = await Delivery.findById(req.params.id);
    if (!delivery) throw new AppError('Delivery order not found', 404);

    if (input.vehicleNumber !== undefined) delivery.vehicleNumber = input.vehicleNumber.trim();
    if (input.driverName !== undefined) delivery.driverName = input.driverName.trim();

    const deliveredLogItems: { productName: string; quantity: number; unit: string }[] = [];

    if (input.deliveries && input.deliveries.length > 0) {
      for (const upd of input.deliveries) {
        if (upd.deliverNowQty <= 0) continue;
        const item = delivery.items.find((i: any) => String(i.productId) === upd.productId);
        if (!item) continue;

        const addQty = Math.min(item.pendingQty, upd.deliverNowQty);
        if (addQty <= 0) continue;

        item.deliveredQty = Number((item.deliveredQty + addQty).toFixed(3));
        item.pendingQty = Number((item.orderedQty - item.deliveredQty).toFixed(3));
        deliveredLogItems.push({
          productName: item.productName,
          quantity: addQty,
          unit: item.unit,
        });
      }
    }

    const totalPending = delivery.items.reduce((sum: number, i: any) => sum + i.pendingQty, 0);
    const totalDelivered = delivery.items.reduce((sum: number, i: any) => sum + i.deliveredQty, 0);

    let nextStatus: DeliveryStatus = input.status || delivery.status;
    if (input.status !== 'Cancelled') {
      if (totalPending <= 0) {
        nextStatus = 'Delivered';
      } else if (totalDelivered > 0) {
        nextStatus = 'Partially Delivered';
      }
    }

    delivery.status = nextStatus;
    delivery.history.push({
      date: new Date(),
      status: nextStatus,
      itemsDelivered: deliveredLogItems,
      vehicleNumber: delivery.vehicleNumber,
      driverName: delivery.driverName,
      notes: input.notes?.trim() || `Status updated to ${nextStatus}`,
    });

    await delivery.save();
    sendOk(res, delivery, 'Delivery updated');
  } catch (err) {
    next(err);
  }
}
