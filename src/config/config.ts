const env = (key: string, fallback: string) => process.env[key] ?? fallback;
const envInt = (key: string, fallback: number) =>
  parseInt(process.env[key] ?? String(fallback), 10);

/** Parse NOTIFICATION_BCC (comma-separated emails). Returns undefined when empty. */
export function parseNotificationBcc(raw?: string): string[] | undefined {
  const source = raw !== undefined ? raw : env('NOTIFICATION_BCC', '');
  const parsed = String(source)
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : undefined;
}

const notificationBcc = parseNotificationBcc() ?? [];

const defaultAdminEmail = env('ADMIN_EMAIL', '');
const defaultConnectorUrl = env('CONNECTOR_URL', '');

export const fileUploadConfig = {
  maxImages: envInt('MAX_IMAGES', 10),
};

/** Keys in `system_config` (enabled rows) for booking party limits. */
export const BOOKING_SYSTEM_CONFIG_KEYS = {
  maxGuests: 'BUSINESS.BOOKING.MAX_GUESTS',
  maxChildren: 'BUSINESS.BOOKING.MAX_CHILDREN',
  maxPets: 'BUSINESS.BOOKING.MAX_PETS',
} as const;

export const concernConfig = {
  adminEmail: env('ADMIN_EMAIL', defaultAdminEmail),
  notificationServiceUrl: env('NOTIFICATION_URL', 'http://localhost:9595'),
  connectorServiceUrl: env('CONNECTOR_URL', defaultConnectorUrl),
  /** BCC addresses for admin notifications (from NOTIFICATION_BCC, comma-separated). */
  notificationBcc,
};

export const expertAdviceConfig = {
  adminEmail: env('EXPERT_ADVICE_ADMIN_EMAIL', '') || 'info@aoapark.com',
  notificationServiceUrl: concernConfig.notificationServiceUrl,
  connectorServiceUrl: concernConfig.connectorServiceUrl,
  notificationBcc: concernConfig.notificationBcc,
};

/** Allowed file extensions for resume upload (default: PDF only). Add e.g. 'doc', 'docx' to allow more. */
export const CAREER_RESUME_ALLOWED_EXTENSIONS = ['pdf'] as const;

/** MIME types for each allowed extension. Add entries when adding to CAREER_RESUME_ALLOWED_EXTENSIONS. */
export const CAREER_RESUME_ALLOWED_MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  // doc: 'application/msword',
  // docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Max resume file size in bytes (default 5 MB). */
export const CAREER_RESUME_MAX_SIZE_BYTES = 5 * 1024 * 1024;

export const careerConfig = {
  adminEmail: env('CAREER_ADMIN_EMAIL', '') || concernConfig.adminEmail,
  notificationServiceUrl: concernConfig.notificationServiceUrl,
  connectorServiceUrl: concernConfig.connectorServiceUrl,
  notificationBcc: concernConfig.notificationBcc,
  resumeAllowedExtensions:
    CAREER_RESUME_ALLOWED_EXTENSIONS as unknown as string[],
  resumeAllowedMimeTypes: CAREER_RESUME_ALLOWED_MIME_TYPES,
  resumeMaxSizeBytes: CAREER_RESUME_MAX_SIZE_BYTES,
};

export const campaignConfig = {
  adminEmail: env('CAMPAIGN_ADMIN_EMAIL', '') || concernConfig.adminEmail,
  notificationServiceUrl: concernConfig.notificationServiceUrl,
  notificationBcc: concernConfig.notificationBcc,
};
