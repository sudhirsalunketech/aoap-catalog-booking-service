const env = (key: string, fallback: string) => process.env[key] ?? fallback;
const envInt = (key: string, fallback: number) =>
  parseInt(process.env[key] ?? String(fallback), 10);

const defaultAdminEmail = 'it-admin@odyssey-resorts.com';
const defaultConnectorUrl = 'http://localhost:9797';

export const fileUploadConfig = {
  maxImages: envInt('MAX_IMAGES', 10),
};

export const bookingConfig = {
  maxGuests: envInt('MAX_GUESTS', 16),
};

export const concernConfig = {
  adminEmail: env('ADMIN_EMAIL', defaultAdminEmail),
  notificationServiceUrl: env('NOTIFICATION_SERVICE_URL', 'http://localhost:9595'),
  connectorServiceUrl: env('CONNECTOR_URL', defaultConnectorUrl),
};

export const expertAdviceConfig = {
  adminEmail: env('EXPERT_ADVICE_ADMIN_EMAIL', '') || concernConfig.adminEmail,
  notificationServiceUrl: concernConfig.notificationServiceUrl,
  connectorServiceUrl: concernConfig.connectorServiceUrl,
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
  resumeAllowedExtensions: CAREER_RESUME_ALLOWED_EXTENSIONS as unknown as string[],
  resumeAllowedMimeTypes: CAREER_RESUME_ALLOWED_MIME_TYPES,
  resumeMaxSizeBytes: CAREER_RESUME_MAX_SIZE_BYTES,
};
