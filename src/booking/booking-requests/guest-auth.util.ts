import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

export type AuthenticatedGuestRequest = Request & {
  user?: {
    sub?: string | number;
    userId?: string | number;
    guestId?: string | number;
  };
};

/**
 * Resolve guest id from JWT user, gateway headers, or Bearer token payload.
 * Same pattern as GET /api/booking/my-bookings.
 */
export function tryResolveGuestIdFromRequest(
  req: AuthenticatedGuestRequest,
): string | undefined {
  const guestIdFromUser = (
    req.user?.guestId ??
    req.user?.sub ??
    req.user?.userId
  )?.toString();

  const rawGuestIdHeader =
    req.headers['x-aoap-sub'] ??
    req.headers['x-guest-id'] ??
    req.headers['x-guestid'];
  const guestIdFromHeader = Array.isArray(rawGuestIdHeader)
    ? rawGuestIdHeader[0]
    : rawGuestIdHeader;

  let guestId = guestIdFromUser ?? guestIdFromHeader?.toString();

  if (!guestId) {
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
            guestId?: string | number;
          };
          guestId =
            payload.guestId?.toString() ??
            payload.sub?.toString() ??
            payload.userId?.toString();
        }
      } catch {
        return undefined;
      }
    }
  }

  return guestId;
}

export function resolveGuestIdFromRequest(
  req: AuthenticatedGuestRequest,
): string {
  const guestId = tryResolveGuestIdFromRequest(req);
  if (!guestId) {
    throw new UnauthorizedException(
      'Authentication required. Pass a valid Bearer token in the Authorization header.',
    );
  }
  return guestId;
}
