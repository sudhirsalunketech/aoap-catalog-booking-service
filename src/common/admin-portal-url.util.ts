import { ConfigService } from '@nestjs/config';

export const ADMIN_COUPON_LIST_PATH = '/coupon-management/coupon';

/** Same login-form URLs as aoap-deploy env backups, keyed by APP_ENV. */
const ADMIN_LOGIN_URL_BY_APP_ENV: Record<string, string> = {
  dev: 'http://dev-admin.aoap.me:5173/signin',
  development: 'http://localhost:5173/signin',
  local: 'http://localhost:5173/signin',
  stage: 'http://stage-admin.aoap.me:5173/signin',
  stg: 'http://stage-admin.aoap.me:5173/signin',
  prod: 'http://admin.aoapark.com:5173/signin',
  production: 'http://admin.aoapark.com:5173/signin',
};

/** Admin sign-in URL for the current environment (login form). */
export function resolveAdminLoginFormUrl(config: ConfigService): string | null {
  const configured =
    config.get<string>('ADMIN_LOGIN_URL') ||
    config.get<string>('ADMIN_WEB_URL') ||
    config.get<string>('WEBPORTAL_ADMIN_URL') ||
    '';

  const normalized = normalizeAbsoluteUrl(configured);
  if (normalized) {
    return ensureSignInPath(normalized, configured);
  }

  const appEnv = resolveAppEnv(config);
  const fallback = ADMIN_LOGIN_URL_BY_APP_ENV[appEnv];
  return fallback ? normalizeAbsoluteUrl(fallback) : null;
}

/** Coupon list URL: same domain as login form + /coupon-management/coupon */
export function resolveAdminCouponListUrl(config: ConfigService): string {
  const explicitListUrl = normalizeAbsoluteUrl(
    config.get<string>('ADMIN_COUPON_LIST_URL') || '',
  );
  if (explicitListUrl) {
    return explicitListUrl;
  }

  const loginFormUrl = resolveAdminLoginFormUrl(config);
  if (loginFormUrl) {
    return buildAdminPortalPathFromLoginForm(
      loginFormUrl,
      ADMIN_COUPON_LIST_PATH,
    );
  }

  return '#';
}

export function buildAdminPortalPathFromLoginForm(
  loginFormUrl: string,
  targetPath: string,
): string {
  const normalized = normalizeAbsoluteUrl(loginFormUrl);
  if (!normalized) {
    return '#';
  }

  const pathname = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;

  try {
    const url = new URL(normalized);
    url.pathname = pathname;
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    const base = stripAdminAuthPath(normalized).replace(/\/$/, '');
    return `${base}${pathname}`;
  }
}

function resolveAppEnv(config: ConfigService): string {
  return (
    config.get<string>('APP_ENV') ||
    config.get<string>('NODE_ENV') ||
    'dev'
  )
    .trim()
    .toLowerCase();
}

function ensureSignInPath(
  normalizedUrl: string,
  rawConfigured: string,
): string {
  try {
    const url = new URL(normalizedUrl);
    const path = url.pathname.replace(/\/$/, '');
    if (!path || path === '/') {
      const rawPath = rawConfigured.includes('/signin')
        ? '/signin'
        : rawConfigured.includes('/admin/login')
          ? '/admin/login'
          : '/signin';
      url.pathname = rawPath;
    }
    return url.toString();
  } catch {
    return normalizedUrl;
  }
}

function stripAdminAuthPath(url: string): string {
  return url
    .replace(/\/admin\/login\/?$/i, '')
    .replace(/\/signin\/?$/i, '')
    .replace(/\/login\/?$/i, '');
}

export function normalizeAbsoluteUrl(url: string): string | null {
  const raw = (url || '').trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw)) return `https://${raw}`;
  return null;
}
