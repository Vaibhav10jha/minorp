import { Response } from 'express';

export function sendOk<T>(res: Response, data: T, message = 'Success', status = 200) {
  return res.status(status).json({
    success: true,
    message,
    data,
  });
}

export function sendCreated<T>(res: Response, data: T, message = 'Created') {
  return sendOk(res, data, message, 201);
}

export function sendPaginated<T>(
  res: Response,
  items: T[],
  total: number,
  page: number,
  limit: number,
  extra?: Record<string, unknown>
) {
  return res.status(200).json({
    success: true,
    data: items,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    ...(extra || {}),
  });
}

export function sendError(
  res: Response,
  message: string,
  status = 400,
  details?: unknown
) {
  return res.status(status).json({
    success: false,
    message,
    ...(details ? { details } : {}),
  });
}
