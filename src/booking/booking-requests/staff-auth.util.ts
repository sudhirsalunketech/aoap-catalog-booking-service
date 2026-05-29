import type { Request } from 'express';

export type AuthenticatedStaffRequest = Request & {
  user?: {
    sub?: string | number;
    userId?: string | number;
    email?: string;
  };
};

/** Resolve staff id from JWT user or gateway headers (optional). */
export function tryResolveStaffIdFromRequest(
  req: AuthenticatedStaffRequest,
): string | undefined {
  const fromUser = (req.user?.userId ?? req.user?.sub)?.toString();

  const rawHeader = req.headers['x-aoap-sub'] ?? req.headers['x-staff-id'];
  const fromHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  return fromUser ?? fromHeader?.toString();
}
