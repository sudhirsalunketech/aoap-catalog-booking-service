import { BadRequestException } from '@nestjs/common';
import { Request } from 'express';

/**
 * Cart session from `cartSessionToken` httpOnly cookie (set by POST /api/cart/add-item),
 * or `cartSessionToken` request header for server-side / scripted clients.
 */
export function getCartSessionTokenFromRequest(req: Request): string {
  const fromCookie = req.cookies?.cartSessionToken;
  const headerVal = req.headers['cartsessiontoken'];
  const fromHeader =
    typeof headerVal === 'string'
      ? headerVal
      : Array.isArray(headerVal)
        ? headerVal[0]
        : undefined;
  const token = fromCookie || fromHeader;
  if (!token || typeof token !== 'string') {
    throw new BadRequestException(
      'Cart session token is required via cartSessionToken cookie or cartSessionToken header.',
    );
  }
  return token;
}
