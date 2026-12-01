import { AuditLog } from '../models/AuditLog';
import { AuthenticatedRequest } from '../middleware/auth';

export async function recordAudit(params: {
  req?: AuthenticatedRequest;
  userId?: string;
  userEmail?: string;
  userRole?: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await AuditLog.create({
      userId: params.req?.user?.id || params.userId,
      userEmail: params.req?.user?.email || params.userEmail,
      userRole: params.req?.user?.role || params.userRole,
      action: params.action,
      resource: params.resource,
      resourceId: params.resourceId,
      details: params.details,
      ipAddress: params.req?.ip,
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err);
  }
}
