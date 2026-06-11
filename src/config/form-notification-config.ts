import { parseNotificationBcc } from './config';

/** Keys in `common.system_config` for form notification emails. */
export const FORM_NOTIFICATION_SYSTEM_CONFIG_KEYS = {
  adminEmail: 'NOTIFICATION.FORM.ADMIN_EMAIL',
  bcc: 'NOTIFICATION.FORM.BCC',
  contact: 'NOTIFICATION.FORM.CONTACT.ADMIN_EMAIL',
  concern: 'NOTIFICATION.FORM.CONCERN.ADMIN_EMAIL',
  groupBooking: 'NOTIFICATION.FORM.GROUP_BOOKING.ADMIN_EMAIL',
  career: 'NOTIFICATION.FORM.CAREER.ADMIN_EMAIL',
  expertAdvice: 'NOTIFICATION.FORM.EXPERT_ADVICE.ADMIN_EMAIL',
  campaign: 'NOTIFICATION.FORM.CAMPAIGN.ADMIN_EMAIL',
  newsletter: 'NOTIFICATION.FORM.NEWSLETTER.ADMIN_EMAIL',
} as const;

export type FormNotificationForm =
  keyof typeof FORM_NOTIFICATION_SYSTEM_CONFIG_KEYS;

type SystemConfigKeyReader = {
  findByKey(key: string): Promise<{ configValue: string }>;
};

const FORM_RESOLUTION: Record<
  FormNotificationForm,
  { envKeys: string[]; staticFallback?: string }
> = {
  adminEmail: { envKeys: ['ADMIN_EMAIL'] },
  bcc: { envKeys: ['NOTIFICATION_BCC'] },
  contact: { envKeys: ['CONTACT_ADMIN_EMAIL', 'ADMIN_EMAIL'] },
  concern: { envKeys: ['ADMIN_EMAIL'] },
  groupBooking: { envKeys: ['GROUP_BOOKING_ADMIN_EMAIL', 'ADMIN_EMAIL'] },
  career: { envKeys: ['CAREER_ADMIN_EMAIL', 'ADMIN_EMAIL'] },
  expertAdvice: {
    envKeys: ['EXPERT_ADVICE_ADMIN_EMAIL', 'ADMIN_EMAIL'],
    staticFallback: 'info@aoapark.com',
  },
  campaign: { envKeys: ['CAMPAIGN_ADMIN_EMAIL', 'ADMIN_EMAIL'] },
  newsletter: { envKeys: ['ADMIN_EMAIL'] },
};

async function readSystemConfigString(
  systemConfigRepo: SystemConfigKeyReader,
  key: string,
): Promise<string | undefined> {
  try {
    const cfg = await systemConfigRepo.findByKey(key);
    const raw = cfg?.configValue;
    if (raw != null && String(raw).trim() !== '') {
      return String(raw).trim();
    }
  } catch {
    // missing or disabled in system_config
  }
  return undefined;
}

function readEnvString(
  getEnv: (key: string) => string | undefined,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = getEnv(key)?.trim();
    if (value) {
      return value;
    }
  }
  return undefined;
}

/**
 * Resolves a form admin email: form-specific system_config → default system_config → env → static fallback.
 */
export async function resolveFormAdminEmail(
  systemConfigRepo: SystemConfigKeyReader,
  form: FormNotificationForm,
  getEnv: (key: string) => string | undefined,
): Promise<string> {
  const systemKey = FORM_NOTIFICATION_SYSTEM_CONFIG_KEYS[form];
  const { envKeys, staticFallback } = FORM_RESOLUTION[form];

  const fromSystem =
    (await readSystemConfigString(systemConfigRepo, systemKey)) ??
    (form !== 'adminEmail'
      ? await readSystemConfigString(
          systemConfigRepo,
          FORM_NOTIFICATION_SYSTEM_CONFIG_KEYS.adminEmail,
        )
      : undefined);

  if (fromSystem) {
    return fromSystem;
  }

  return (
    readEnvString(getEnv, envKeys) ??
    staticFallback ??
    readEnvString(getEnv, FORM_RESOLUTION.adminEmail.envKeys) ??
    ''
  );
}

/**
 * Resolves BCC list: system_config → NOTIFICATION_BCC env.
 */
export async function resolveFormNotificationBcc(
  systemConfigRepo: SystemConfigKeyReader,
  getEnv: (key: string) => string | undefined,
): Promise<string[] | undefined> {
  const fromSystem = await readSystemConfigString(
    systemConfigRepo,
    FORM_NOTIFICATION_SYSTEM_CONFIG_KEYS.bcc,
  );
  if (fromSystem) {
    return parseNotificationBcc(fromSystem);
  }

  return parseNotificationBcc(getEnv('NOTIFICATION_BCC'));
}
