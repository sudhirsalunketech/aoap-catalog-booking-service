export const fileUploadConfig = {
  maxImages: 10, // change this value as per your requirement
};

export const bookingConfig = {
  maxGuests: parseInt(process.env.MAX_GUESTS || '16', 10), // Maximum number of guests allowed in search
};

export const concernConfig = {
  adminEmail: process.env.CONCERN_ADMIN_EMAIL || 'it-admin@odyssey-resorts.com',
  notificationServiceUrl: process.env.NOTIFICATION_SERVICE_URL || '',
};

export const expertAdviceConfig = {
  adminEmail:
    process.env.EXPERT_ADVICE_ADMIN_EMAIL ||
    process.env.CONCERN_ADMIN_EMAIL ||
    'it-admin@odyssey-resorts.com',
  notificationServiceUrl:
    process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:9595',
};
