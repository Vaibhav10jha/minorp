import { Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated } from '../utils/apiResponse';
import { recordAudit } from '../utils/audit';

export async function listUsers(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const users = await User.find().sort({ createdAt: -1 }).lean();
    sendOk(
      res,
      users.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        role: u.role,
        isActive: u.isActive,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      }))
    );
  } catch (err) {
    next(err);
  }
}

const createUserSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  phone: z.string().max(20).optional(),
  password: z.string().min(6).max(100),
  role: z.enum(['owner', 'manager', 'billing_staff', 'accountant']),
});

export async function createUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = createUserSchema.parse(req.body);
    const email = input.email.toLowerCase().trim();
    const exists = await User.findOne({ email });
    if (exists) throw new AppError('User with this email already exists.', 409);

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await User.create({
      name: input.name.trim(),
      email,
      phone: input.phone?.trim() || '',
      passwordHash,
      role: input.role,
      isActive: true,
    });

    await recordAudit({
      req,
      action: 'CREATE_USER',
      resource: 'User',
      resourceId: String(user._id),
      details: { role: user.role, email: user.email },
    });

    sendCreated(res, {
      id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
    }, 'Staff account created');
  } catch (err) {
    next(err);
  }
}

const updateUserSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  phone: z.string().max(20).optional(),
  role: z.enum(['owner', 'manager', 'billing_staff', 'accountant']).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6).max(100).optional(),
});

export async function updateUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = updateUserSchema.parse(req.body);
    const target = await User.findById(req.params.id);
    if (!target) throw new AppError('User not found', 404);

    if (String(target._id) === req.user!.id && input.isActive === false) {
      throw new AppError('You cannot deactivate your own active owner account.', 400);
    }

    if (input.name) target.name = input.name.trim();
    if (input.phone !== undefined) target.phone = input.phone.trim();
    if (input.role) target.role = input.role;
    if (input.isActive !== undefined) target.isActive = input.isActive;
    if (input.newPassword) {
      target.passwordHash = await bcrypt.hash(input.newPassword, 10);
    }

    await target.save();

    await recordAudit({
      req,
      action: 'UPDATE_USER',
      resource: 'User',
      resourceId: String(target._id),
      details: { role: target.role, isActive: target.isActive },
    });

    sendOk(res, {
      id: String(target._id),
      name: target.name,
      email: target.email,
      phone: target.phone,
      role: target.role,
      isActive: target.isActive,
    }, 'User updated');
  } catch (err) {
    next(err);
  }
}
