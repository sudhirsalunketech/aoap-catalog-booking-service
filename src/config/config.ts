export const fileUploadConfig = {
  maxImages: 10, // change this value as per your requirement
};

export const bookingConfig = {
  maxGuests: parseInt(process.env.MAX_GUESTS || '16', 10), // Maximum number of guests allowed in search
};

export const concernConfig = {
  adminEmail: process.env.CONCERN_ADMIN_EMAIL || 'sudhir@odyssey-resorts.com',
  notificationServiceUrl: process.env.NOTIFICATION_SERVICE_URL || '',
};
