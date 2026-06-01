import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

/** In-memory rate limit for calculate-payment (per IP + cartId). */
@Injectable()
export class PartialPaymentRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<
    string,
    { count: number; resetAt: number }
  >();

  /** Max requests per window — security test sends 25; expect 429 after this. */
  private readonly limit = 20;
  private readonly windowMs = 60_000;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      ip?: string;
      body?: { cartId?: string };
    }>();
    const ip = String(request.ip || 'unknown');
    const cartId = String(request.body?.cartId || 'unknown');
    const key = `${ip}:${cartId}`;
    const now = Date.now();

    let bucket = this.buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > this.limit) {
      throw new HttpException(
        'Too many payment calculation requests. Please try again shortly.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
