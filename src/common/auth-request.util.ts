import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

export type AuthenticatedStaffRequest = Request & {
  user?: {
    sub?: string | number;
    userId?: string | number;
    staffId?: string | number;
    staff_id?: string | number;
  };
};

/**
 * Resolve staff/admin id from JWT user, gateway headers, or Bearer token payload.
 * Same pattern as GET /api/booking/my-bookings (staff/admin Bearer JWT only).
 */
export function tryResolveStaffIdFromRequest(
  req: AuthenticatedStaffRequest,
): string | undefined {
  const staffIdFromUser = (
    req.user?.staffId ??
    req.user?.staff_id ??
    req.user?.sub ??
    req.user?.userId
  )?.toString();

  const rawStaffHeader =
    req.headers['x-aoap-sub'] ??
    req.headers['x-staff-id'] ??
    req.headers['x-staffid'] ??
    req.headers['x-aoap-staff-id'] ??
    req.headers['x-aoap-staffid'];
  const staffIdFromHeader = Array.isArray(rawStaffHeader)
    ? rawStaffHeader[0]
    : rawStaffHeader;

  let staffId = staffIdFromUser ?? staffIdFromHeader?.toString();

  if (!staffId) {
    const authHeader = req.headers['authorization'];
    const bearerToken =
      (Array.isArray(authHeader) ? authHeader[0] : authHeader) ?? '';
    if (bearerToken.startsWith('Bearer ')) {
      const token = bearerToken.slice(7);
      try {
        const payloadPart = token.split('.')[1];
        if (payloadPart) {
          const normalizedPayload = payloadPart
            .replace(/-/g, '+')
            .replace(/_/g, '/');
          const paddedPayload =
            normalizedPayload +
            '='.repeat((4 - (normalizedPayload.length % 4)) % 4);
          const decodedPayload = Buffer.from(paddedPayload, 'base64').toString(
            'utf-8',
          );
          const payload = JSON.parse(decodedPayload) as {
            sub?: string | number;
            userId?: string | number;
            staffId?: string | number;
            staff_id?: string | number;
          };
          staffId =
            payload.staffId?.toString() ??
            payload.staff_id?.toString() ??
            payload.sub?.toString() ??
            payload.userId?.toString();
        }
      } catch {
        return undefined;
      }
    }
  }

  return staffId;
}

export function resolveStaffIdFromRequest(
  req: AuthenticatedStaffRequest,
): string {
  const staffId = tryResolveStaffIdFromRequest(req);
  if (!staffId) {
    throw new UnauthorizedException(
      'Authentication failed. Please log in and try again.',
    );
  }
  return staffId;
}

/** Requires `Authorization: Bearer <token>` (guest or staff checkout/admin JWT). */
export function ensureBearerTokenPresent(req: Request): void {
  const authHeader = req.headers['authorization'];
  const bearerToken =
    (Array.isArray(authHeader) ? authHeader[0] : authHeader) ?? '';
  if (!bearerToken.startsWith('Bearer ')) {
    throw new UnauthorizedException(
      'Authentication failed. Please log in and try again.',
    );
  }
}
