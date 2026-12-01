import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User';
import { env } from '../config/env';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendOk, sendCreated } from '../utils/apiResponse';
import { recordAudit } from '../utils/audit';
import { seedInitialBusinessData } from '../services/seedService';

function signToken(user: { _id: unknown; role: string }) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function setAuthCookie(res: Response, token: string) {
  const isHttps = env.APP_URL.startsWith('https://') || env.NODE_ENV === 'production';
  const parts = [
    `mx_token=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAuthCookie(res: Response) {
  const isHttps = env.APP_URL.startsWith('https://') || env.NODE_ENV === 'production';
  const parts = ['mx_token=', 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function getAuthStatus(_req: Request, res: Response, next: NextFunction) {
  try {
    const userCount = await User.countDocuments();
    sendOk(res, { needsSetup: userCount === 0 });
  } catch (err) {
    next(err);
  }
}

const setupOwnerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  phone: z.string().max(20).optional(),
  password: z.string().min(6).max(100),
});

export async function setupOwner(req: Request, res: Response, next: NextFunction) {
  try {
    const existingCount = await User.countDocuments();
    if (existingCount > 0) {
      throw new AppError('Shop owner account has already been claimed. Please sign in.', 403);
    }

    const input = setupOwnerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 10);

    const owner = await User.create({
      name: input.name.trim(),
      email: input.email.toLowerCase().trim(),
      phone: input.phone?.trim(),
      passwordHash,
      role: 'owner',
      isActive: true,
      lastLoginAt: new Date(),
    });

    // Ensure sample Indian building material data is seeded for this shop
    await seedInitialBusinessData(String(owner._id), owner.name);

    const token = signToken(owner);
    setAuthCookie(res, token);

    await recordAudit({
      userId: String(owner._id),
      userEmail: owner.email,
      userRole: owner.role,
      action: 'OWNER_SETUP',
      resource: 'User',
      resourceId: String(owner._id),
    });

    sendCreated(res, {
      token,
      user: {
        id: String(owner._id),
        name: owner.name,
        email: owner.email,
        phone: owner.phone,
        role: owner.role,
      },
    }, 'Owner account created successfully');
  } catch (err) {
    next(err);
  }
}

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  phone: z.string().max(20).optional(),
  password: z.string().min(6).max(100),
});

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const input = registerSchema.parse(req.body);
    const email = input.email.toLowerCase().trim();
    const exists = await User.findOne({ email });
    if (exists) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const userCount = await User.countDocuments();
    const role = userCount === 0 ? 'owner' : 'billing_staff';
    const passwordHash = await bcrypt.hash(input.password, 10);

    const user = await User.create({
      name: input.name.trim(),
      email,
      phone: input.phone?.trim(),
      passwordHash,
      role,
      isActive: true,
      lastLoginAt: new Date(),
    });

    await seedInitialBusinessData(String(user._id), user.name);

    const token = signToken(user);
    setAuthCookie(res, token);

    await recordAudit({
      userId: String(user._id),
      userEmail: user.email,
      userRole: user.role,
      action: 'REGISTER',
      resource: 'User',
      resourceId: String(user._id),
    });

    sendCreated(res, {
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    }, 'Account registered successfully');
  } catch (err) {
    next(err);
  }
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const input = loginSchema.parse(req.body);
    const email = input.email.toLowerCase().trim();

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid email or password.', 401);
    }
    if (!user.isActive) {
      throw new AppError('Your account has been deactivated. Contact the shop owner.', 403);
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password.', 401);
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);
    setAuthCookie(res, token);

    await recordAudit({
      userId: String(user._id),
      userEmail: user.email,
      userRole: user.role,
      action: 'LOGIN',
      resource: 'User',
      resourceId: String(user._id),
    });

    sendOk(res, {
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    }, 'Signed in successfully');
  } catch (err) {
    next(err);
  }
}

export async function logout(_req: Request, res: Response) {
  clearAuthCookie(res);
  sendOk(res, null, 'Signed out successfully');
}

export async function getMe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.user!.id);
    if (!user) throw new AppError('User not found', 404);
    const token = signToken(user);
    sendOk(res, {
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        lastLoginAt: user.lastLoginAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

const updateProfileSchema = z.object({
  name: z.string().min(2).max(80),
  phone: z.string().max(20).optional(),
});

export async function updateProfile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = updateProfileSchema.parse(req.body);
    const user = await User.findByIdAndUpdate(
      req.user!.id,
      { name: input.name.trim(), phone: input.phone?.trim() || '' },
      { new: true }
    );
    if (!user) throw new AppError('User not found', 404);
    sendOk(res, {
      id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    }, 'Profile updated');
  } catch (err) {
    next(err);
  }
}

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(100),
});

export async function changePassword(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = changePasswordSchema.parse(req.body);
    const user = await User.findById(req.user!.id).select('+passwordHash');
    if (!user) throw new AppError('User not found', 404);

    const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!valid) throw new AppError('Current password is incorrect.', 400);

    user.passwordHash = await bcrypt.hash(input.newPassword, 10);
    await user.save();

    await recordAudit({
      req,
      action: 'CHANGE_PASSWORD',
      resource: 'User',
      resourceId: String(user._id),
    });

    sendOk(res, null, 'Password updated successfully');
  } catch (err) {
    next(err);
  }
}

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      // Never leak account existence
      sendOk(res, { resetRequested: true }, 'If an account matches this email, a reset token has been generated.');
      return;
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.resetTokenHash = tokenHash;
    user.resetTokenExpiry = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    // In local/MVP mode without SMTP configured, log securely on server and advise user to ask Owner or use reset flow
    console.log(`[MaterialX Auth] Password reset requested for ${user.email}. Token expires in 30 mins.`);
    sendOk(res, {
      resetRequested: true,
      note: 'Reset token generated for 30 minutes. Ask the Shop Owner to reset staff passwords directly in Settings > Team & Roles if email delivery is not configured.',
    });
  } catch (err) {
    next(err);
  }
}

const resetPasswordSchema = z.object({
  email: z.string().email(),
  token: z.string().min(10),
  newPassword: z.string().min(6).max(100),
});

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const input = resetPasswordSchema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(input.token).digest('hex');
    const user = await User.findOne({
      email: input.email.toLowerCase().trim(),
      resetTokenHash: tokenHash,
      resetTokenExpiry: { $gt: new Date() },
    }).select('+resetTokenHash +resetTokenExpiry');

    if (!user) {
      throw new AppError('Invalid or expired password reset token.', 400);
    }

    user.passwordHash = await bcrypt.hash(input.newPassword, 10);
    user.resetTokenHash = undefined;
    user.resetTokenExpiry = undefined;
    await user.save();

    sendOk(res, null, 'Password has been reset. You can now sign in.');
  } catch (err) {
    next(err);
  }
}
