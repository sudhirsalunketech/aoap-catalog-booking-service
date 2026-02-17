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

export const careerConfig = {
  adminEmail: env('CAREER_ADMIN_EMAIL', '') || concernConfig.adminEmail,
  notificationServiceUrl: concernConfig.notificationServiceUrl,
  connectorServiceUrl: concernConfig.connectorServiceUrl,
};
