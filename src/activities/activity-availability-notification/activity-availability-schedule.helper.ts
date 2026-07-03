const DEFAULT_LEAD_HOURS = 3;

export type ZonedClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

export function resolveLeadHours(raw: string | undefined): number {
  const parsed = Number(String(raw ?? '').trim());
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_LEAD_HOURS;
  }
  return parsed;
}

export function getZonedClock(date: Date, timezone: string): ZonedClock {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(date);

  const read = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
  };
}

export function formatYmd(
  clock: Pick<ZonedClock, 'year' | 'month' | 'day'>,
): string {
  const month = String(clock.month).padStart(2, '0');
  const day = String(clock.day).padStart(2, '0');
  return `${clock.year}-${month}-${day}`;
}

/** 24-hour clock string (HH:mm or HH:mm:ss) → minutes since midnight. */
export function clockToMinutes(clock: string): number | null {
  const match = String(clock)
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }

  return hours * 60 + minutes;
}

/**
 * True when local park time is inside [firstSlot − leadHours, firstSlot) on the same day.
 * Example: first slot 09:00, lead 3h → send window 06:00–08:59.
 */
export function shouldSendActivityAvailabilityNow(params: {
  now: Date;
  timezone: string;
  earliestSlotStartTime: string;
  leadHours?: number;
}): boolean {
  const leadHours = params.leadHours ?? DEFAULT_LEAD_HOURS;
  const firstSlotMinutes = clockToMinutes(params.earliestSlotStartTime);
  if (firstSlotMinutes === null) {
    return false;
  }

  const zoned = getZonedClock(params.now, params.timezone);
  const nowMinutes = zoned.hour * 60 + zoned.minute;
  const windowStartMinutes = firstSlotMinutes - leadHours * 60;

  if (windowStartMinutes < 0) {
    return false;
  }

  return nowMinutes >= windowStartMinutes && nowMinutes < firstSlotMinutes;
}

export function buildSentLedgerKey(propertyId: number, ymd: string): string {
  return `${propertyId}:${ymd}`;
}
