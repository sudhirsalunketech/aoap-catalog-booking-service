import { BadRequestException } from '@nestjs/common';
import { Request } from 'express';

/**
 * Cart session from any of:
 * - `cartSessionToken` httpOnly cookie (POST /api/cart/add-item)
 * - `cartSessionToken` request header
 * - `sessionToken` query param (GET)
 * - `sessionToken` request body (POST calculate-payment)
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
  const queryVal = req.query?.sessionToken;
  const fromQuery =
    typeof queryVal === 'string'
      ? queryVal
      : Array.isArray(queryVal)
        ? queryVal[0]
        : undefined;
  const bodyToken =
    req.body &&
    typeof req.body === 'object' &&
    typeof req.body.sessionToken === 'string'
      ? req.body.sessionToken
      : undefined;
  const token = fromCookie || fromHeader || fromQuery || bodyToken;
  if (!token || typeof token !== 'string') {
    throw new BadRequestException(
      'Cart session token is required via cartSessionToken cookie, cartSessionToken header, sessionToken query param, or sessionToken in request body.',
    );
  }
  return token;
}
