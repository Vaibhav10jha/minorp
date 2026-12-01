import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, UserRole } from '../models/User';
import { sendError } from '../utils/apiResponse';

export interface AuthUserPayload {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}

function parseCookieToken(cookieHeader?: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [k, ...rest] = part.trim().split('=');
    if (k === 'mx_token') {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token = '';
    let viaCookie = false;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookieToken = parseCookieToken(req.headers.cookie);
      if (cookieToken) {
        token = cookieToken;
        viaCookie = true;
      }
    }

    if (!token) {
      sendError(res, 'Authentication required. Please sign in.', 401);
      return;
    }

    // For cookie-authenticated state mutations, verify X-Requested-With or same-origin
    if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const requestedWith = req.headers['x-requested-with'];
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const originMatchesHost =
        typeof origin === 'string' && typeof host === 'string' && origin.includes(String(host));
      if (requestedWith !== 'MaterialX' && !originMatchesHost) {
        sendError(res, 'Cross-site request validation failed.', 403);
        return;
      }
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string; role: UserRole };
    const user = await User.findById(decoded.sub).select('name email role isActive');

    if (!user || !user.isActive) {
      sendError(res, 'Account is inactive or not found.', 401);
      return;
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
    };

    next();
  } catch {
    sendError(res, 'Invalid or expired authentication token.', 401);
  }
}
