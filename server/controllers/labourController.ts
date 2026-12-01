import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Labourer } from '../models/Labourer';
import { LabourLedger } from '../models/LabourLedger';
import { Expense } from '../models/Expense';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { runInTransaction } from '../utils/transaction';
import { recordAudit } from '../utils/audit';

const labourerSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().max(25).optional().or(z.literal('')),
  role: z.string().min(2).max(80).optional(),
  dailyWage: z.number().min(0).optional(),
  notes: z.string().max(400).optional(),
  isActive: z.boolean().optional(),
});

export async function listLabourers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const activeOnly = req.query.activeOnly === 'true';

    const query: Record<string, any> = {};
    if (activeOnly) query.isActive = true;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ labourerId: rx }, { name: rx }, { phone: rx }, { role: rx }];
    }

    const labourers = await Labourer.find(query)
      .sort({ isActive: -1, pendingPayablePaise: -1, name: 1 })
      .lean();

    const allForSummary = await Labourer.find().lean();
    const summary = {
      totalLabourers: allForSummary.length,
      activeCount: allForSummary.filter((l) => l.isActive).length,
      totalJobsCount: allForSummary.reduce((sum, l) => sum + (l.totalJobsCount || 0), 0),
      totalEarnedPaise: allForSummary.reduce((sum, l) => sum + (l.totalEarnedPaise || 0), 0),
      totalPaidPaise: allForSummary.reduce((sum, l) => sum + (l.totalPaidPaise || 0), 0),
      totalPendingPayablePaise: allForSummary.reduce((sum, l) => sum + Math.max(0, l.pendingPayablePaise || 0), 0),
    };

    sendOk(res, { labourers, summary });
  } catch (err) {
    next(err);
  }
}

export async function createLabourer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = labourerSchema.parse(req.body);
    const labourerId = await generateBusinessId('LAB', 'labourer', 4, 1001);

    const labourer = await Labourer.create({
      labourerId,
      name: input.name.trim(),
      phone: input.phone?.trim() || '',
      role: input.role?.trim() || 'Loader / Hamal',
      dailyWagePaise: toPaise(input.dailyWage || 0),
      notes: input.notes?.trim() || '',
      isActive: input.isActive ?? true,
    });

    await recordAudit({
      req,
      action: 'CREATE_LABOURER',
      resource: 'Labourer',
      resourceId: labourer.labourerId,
    });

    sendCreated(res, labourer, 'Labourer added');
  } catch (err) {
    next(err);
  }
}

export async function updateLabourer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = labourerSchema.partial().parse(req.body);
    const labourer = await Labourer.findById(req.params.id);
    if (!labourer) throw new AppError('Labourer not found', 404);

    if (input.name !== undefined) labourer.name = input.name.trim();
    if (input.phone !== undefined) labourer.phone = input.phone.trim();
    if (input.role !== undefined) labourer.role = input.role.trim();
    if (input.dailyWage !== undefined) labourer.dailyWagePaise = toPaise(input.dailyWage);
    if (input.notes !== undefined) labourer.notes = input.notes.trim();
    if (input.isActive !== undefined) labourer.isActive = input.isActive;

    await labourer.save();

    await recordAudit({
      req,
      action: 'UPDATE_LABOURER',
      resource: 'Labourer',
      resourceId: labourer.labourerId,
    });

    sendOk(res, labourer, 'Labourer updated');
  } catch (err) {
    next(err);
  }
}

export async function getLabourerWorkAndLedger(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const labourer = await Labourer.findById(req.params.id).lean();
    if (!labourer) throw new AppError('Labourer not found', 404);

    const entries = await LabourLedger.find({ labourerId: labourer._id })
      .sort({ entryDate: -1, createdAt: -1 })
      .limit(200)
      .lean();

    sendOk(res, { labourer, entries });
  } catch (err) {
    next(err);
  }
}

export async function listAllWorkLogs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const labourerId = typeof req.query.labourerId === 'string' ? req.query.labourerId.trim() : '';
    const entryType = typeof req.query.entryType === 'string' ? req.query.entryType.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : '';
    const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));

    const query: Record<string, any> = {};
    if (labourerId && labourerId !== 'all') query.labourerId = labourerId;
    if (entryType && entryType !== 'all') query.entryType = entryType;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { entryId: rx },
        { labourerCode: rx },
        { labourerName: rx },
        { invoiceNumber: rx },
        { customerName: rx },
        { description: rx },
      ];
    }
    if (fromDate || toDate) {
      query.entryDate = {};
      if (fromDate) query.entryDate.$gte = new Date(fromDate);
      if (toDate) {
        const d = new Date(toDate);
        d.setHours(23, 59, 59, 999);
        query.entryDate.$lte = d;
      }
    }

    const [items, total] = await Promise.all([
      LabourLedger.find(query)
        .sort({ entryDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      LabourLedger.countDocuments(query),
    ]);

    sendPaginated(res, items, total, page, limit);
  } catch (err) {
    next(err);
  }
}

const payoutSchema = z.object({
  labourerId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: z.string().min(1).default('Cash'),
  upiReference: z.string().max(100).optional(),
  paymentDate: z.string().optional(),
  notes: z.string().max(400).optional(),
  recordAsShopExpense: z.boolean().optional().default(true),
});

export async function recordLabourPayout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = payoutSchema.parse(req.body);
    const amountPaise = toPaise(input.amount);
    if (amountPaise <= 0) throw new AppError('Payout amount must be greater than zero.', 400);

    const result = await runInTransaction(async (session) => {
      const labourer = await Labourer.findById(input.labourerId).session(session || null);
      if (!labourer) throw new AppError('Labourer not found', 404);

      const entryDate = input.paymentDate ? new Date(input.paymentDate) : new Date();
      const entryId = await generateBusinessId('LPAY', 'labour_ledger', 4, 1001);

      let expenseIdStr: string | undefined;
      if (input.recordAsShopExpense) {
        const expId = await generateBusinessId('EXP', 'expense', 4, 1001);
        await Expense.create(
          [
            {
              expenseId: expId,
              category: 'Labour',
              description: `Wage payout to ${labourer.name} (${labourer.labourerId})${input.notes ? ` · ${input.notes.trim()}` : ''}`,
              amountPaise,
              expenseDate: entryDate,
              paymentMethod: input.paymentMethod,
              notes: input.upiReference ? `Ref: ${input.upiReference.trim()}` : input.notes?.trim() || '',
              recordedBy: req.user!.id,
              recordedByName: req.user!.name,
            },
          ],
          { session: session || undefined }
        );
        expenseIdStr = expId;
      }

      labourer.totalPaidPaise += amountPaise;
      labourer.pendingPayablePaise = labourer.totalEarnedPaise - labourer.totalPaidPaise;
      await labourer.save({ session: session || undefined });

      const [ledgerEntry] = await LabourLedger.create(
        [
          {
            entryId,
            labourerId: labourer._id,
            labourerCode: labourer.labourerId,
            labourerName: labourer.name,
            entryType: 'payout',
            earnedPaise: 0,
            paidPaise: amountPaise,
            balanceAfterPaise: labourer.pendingPayablePaise,
            paymentMethod: input.paymentMethod,
            upiReference: input.upiReference?.trim() || '',
            expenseId: expenseIdStr,
            description:
              input.notes?.trim() ||
              `Owner wage payment via ${input.paymentMethod}${input.upiReference ? ` (${input.upiReference.trim()})` : ''}`,
            entryDate,
            recordedBy: req.user!.id,
            recordedByName: req.user!.name,
          },
        ],
        { session: session || undefined }
      );

      return { labourer, ledgerEntry, expenseId: expenseIdStr };
    });

    await recordAudit({
      req,
      action: 'RECORD_LABOUR_PAYOUT',
      resource: 'Labourer',
      resourceId: result.labourer.labourerId,
      details: { amountPaise, paymentMethod: input.paymentMethod, expenseId: result.expenseId },
    });

    sendCreated(res, result, `Paid ₹${(amountPaise / 100).toFixed(2)} to ${result.labourer.name}`);
  } catch (err) {
    next(err);
  }
}

const manualWorkSchema = z.object({
  labourerId: z.string().min(1),
  amount: z.number().positive(),
  description: z.string().min(2).max(250),
  itemsSummary: z.string().max(250).optional(),
  workDate: z.string().optional(),
});

export async function logManualLabourWork(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = manualWorkSchema.parse(req.body);
    const amountPaise = toPaise(input.amount);
    if (amountPaise <= 0) throw new AppError('Wage amount must be greater than zero.', 400);

    const result = await runInTransaction(async (session) => {
      const labourer = await Labourer.findById(input.labourerId).session(session || null);
      if (!labourer) throw new AppError('Labourer not found', 404);

      const entryDate = input.workDate ? new Date(input.workDate) : new Date();
      const entryId = await generateBusinessId('LWRK', 'labour_ledger', 4, 1001);

      labourer.totalEarnedPaise += amountPaise;
      labourer.pendingPayablePaise = labourer.totalEarnedPaise - labourer.totalPaidPaise;
      labourer.totalJobsCount += 1;
      await labourer.save({ session: session || undefined });

      const [ledgerEntry] = await LabourLedger.create(
        [
          {
            entryId,
            labourerId: labourer._id,
            labourerCode: labourer.labourerId,
            labourerName: labourer.name,
            entryType: 'work_earned',
            itemsSummary: input.itemsSummary?.trim() || 'Yard / Unloading work',
            earnedPaise: amountPaise,
            paidPaise: 0,
            balanceAfterPaise: labourer.pendingPayablePaise,
            description: input.description.trim(),
            entryDate,
            recordedBy: req.user!.id,
            recordedByName: req.user!.name,
          },
        ],
        { session: session || undefined }
      );

      return { labourer, ledgerEntry };
    });

    await recordAudit({
      req,
      action: 'LOG_MANUAL_LABOUR_WORK',
      resource: 'Labourer',
      resourceId: result.labourer.labourerId,
      details: { amountPaise, description: input.description },
    });

    sendCreated(res, result, `Work logged for ${result.labourer.name}`);
  } catch (err) {
    next(err);
  }
}
