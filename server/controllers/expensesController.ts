import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { Expense } from '../models/Expense';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated, sendPaginated } from '../utils/apiResponse';
import { generateBusinessId } from '../utils/idGenerator';
import { toPaise } from '../utils/money';
import { escapeRegex } from '../utils/regex';
import { recordAudit } from '../utils/audit';

const expenseSchema = z.object({
  category: z.enum([
    'Transportation',
    'Labour',
    'Loading and unloading',
    'Rent',
    'Electricity',
    'Fuel',
    'Maintenance',
    'Miscellaneous',
  ]),
  description: z.string().min(2).max(250),
  amount: z.number().positive(),
  expenseDate: z.string().optional(),
  paymentMethod: z.string().min(1).default('Cash'),
  notes: z.string().max(400).optional(),
  attachmentUrl: z.string().max(500).optional(),
});

export async function listExpenses(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : '';
    const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

    const query: Record<string, any> = {};
    if (category && category !== 'all') query.category = category;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ expenseId: rx }, { description: rx }];
    }
    if (fromDate || toDate) {
      query.expenseDate = {};
      if (fromDate) query.expenseDate.$gte = new Date(fromDate);
      if (toDate) {
        const d = new Date(toDate);
        d.setHours(23, 59, 59, 999);
        query.expenseDate.$lte = d;
      }
    }

    const [items, total, allForSummary] = await Promise.all([
      Expense.find(query)
        .sort({ expenseDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Expense.countDocuments(query),
      Expense.find(query).lean(),
    ]);

    const categoryTotals: Record<string, number> = {};
    let totalExpensesPaise = 0;
    for (const exp of allForSummary) {
      totalExpensesPaise += exp.amountPaise;
      categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amountPaise;
    }

    sendPaginated(res, items, total, page, limit, {
      summary: { totalExpensesPaise, categoryTotals },
    });
  } catch (err) {
    next(err);
  }
}

export async function createExpense(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = expenseSchema.parse(req.body);
    const expenseId = await generateBusinessId('EXP', 'expense', 4, 1001);

    const expense = await Expense.create({
      expenseId,
      category: input.category,
      description: input.description.trim(),
      amountPaise: toPaise(input.amount),
      expenseDate: input.expenseDate ? new Date(input.expenseDate) : new Date(),
      paymentMethod: input.paymentMethod,
      notes: input.notes?.trim() || '',
      attachmentUrl: input.attachmentUrl?.trim() || '',
      recordedBy: req.user!.id,
      recordedByName: req.user!.name,
    });

    await recordAudit({
      req,
      action: 'CREATE_EXPENSE',
      resource: 'Expense',
      resourceId: expense.expenseId,
      details: { category: expense.category, amountPaise: expense.amountPaise },
    });

    sendCreated(res, expense, 'Expense recorded');
  } catch (err) {
    next(err);
  }
}

export async function deleteExpense(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) throw new AppError('Expense not found', 404);
    await expense.deleteOne();
    await recordAudit({
      req,
      action: 'DELETE_EXPENSE',
      resource: 'Expense',
      resourceId: expense.expenseId,
    });
    sendOk(res, null, 'Expense deleted');
  } catch (err) {
    next(err);
  }
}
