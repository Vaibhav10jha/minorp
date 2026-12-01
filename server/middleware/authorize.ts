import { NextFunction, Response } from 'express';
import { UserRole } from '../models/User';
import { sendError } from '../utils/apiResponse';
import { AuthenticatedRequest } from './auth';

export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 'Authentication required.', 401);
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      sendError(
        res,
        `Access denied. Role '${req.user.role}' is not authorized to perform this action.`,
        403
      );
      return;
    }

    next();
  };
}
