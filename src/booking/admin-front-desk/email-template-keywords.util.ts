import { ConfigService } from '@nestjs/config';

/**
 * Keywords required by EMAIL_GENERAL_BASIC_TEMPLATE / EMAIL_GENERAL_ADMIN_TEMPLATE.
 * Same keys as notification-service getGeneralTemplate and auth-ums guests service.
 */
export function getEmailTemplateKeywordDefaults(
  config: ConfigService,
): Record<string, string> {
  const webBaseUrl =
    config.get<string>('WEBSITE_URL') ||
    config.get<string>('WEB_BASE_URL') ||
    config.get<string>('FRONTEND_URL') ||
    'https://www.aoapark.com';
  const base = String(webBaseUrl).replace(/\/$/, '');

  return {
    website_url: base,
    aoap_logo_path:
      config.get<string>('AOAP_LOGO_PATH') ||
      `${base}/images/AOA-icon-blk-text-transparent.webp`,
    book_now_url: config.get<string>('BOOK_NOW_URL') || `${base}/listings`,
    about_url:
      config.get<string>('ABOUT_URL') ||
      config.get<string>('ABOUT_US_URL') ||
      `${base}/about`,
    account_url:
      config.get<string>('ACCOUNT_URL') ||
      config.get<string>('MY_ACCOUNT_URL') ||
      `${base}/account`,
    facebook_url: config.get<string>('FACEBOOK_URL') || '#',
    linkedin_url: config.get<string>('LINKEDIN_URL') || '#',
    instagram_url: config.get<string>('INSTAGRAM_URL') || '#',
    youtube_url: config.get<string>('YOUTUBE_URL') || '#',
    help_center_url:
      config.get<string>('HELP_CENTER_URL') || `${base}/help-center`,
    terms_url: config.get<string>('TERMS_URL') || `${base}/terms-of-service`,
    privacy_url:
      config.get<string>('PRIVACY_URL') ||
      config.get<string>('PR_URL') ||
      `${base}/privacy-policy`,
    pr:
      config.get<string>('PRIVACY_URL') ||
      config.get<string>('PR_URL') ||
      `${base}/privacy-policy`,
    current_year: new Date().getFullYear().toString(),
  };
}
