import { formatActivityAvailabilityActivityHeader } from './activity-availability-icon.helper';

/** Unicode emoji used in activity availability Slack reports (not Slack shortcodes). */
export const ACTIVITY_AVAILABILITY_SLACK_EMOJI = {
  reportTitle: '📅',
  property: '🏕',
  dateSection: '📍',
  bookings: '👥',
  available: '🟢',
  full: '🔴',
  limited: '🟡',
  generatedAutomatically: '🤖',
} as const;

const REPORT_DIVIDER = '━━━━━━━━━━━━━━━━━━━━━━';

/** Matches admin portal low-inventory rule (max of 2 or 25% of capacity). */
export function isLimitedAvailability(
  capacity: number,
  available: number,
): boolean {
  if (capacity <= 0 || available <= 0) {
    return false;
  }
  const lowInventoryThreshold = Math.max(2, Math.floor(capacity * 0.25));
  return available < capacity && available <= lowInventoryThreshold;
}

export function formatActivityAvailabilityReportTitle(): string {
  return `${ACTIVITY_AVAILABILITY_SLACK_EMOJI.reportTitle} Activity Availability Report`;
}

export function formatActivityAvailabilityPropertyLine(
  propertyName: string,
): string {
  return `${ACTIVITY_AVAILABILITY_SLACK_EMOJI.property} Property: ${propertyName.trim()}`;
}

export function formatActivityAvailabilityDaySection(
  dayLabel: 'TODAY' | 'TOMORROW',
  dateLabel: string,
  totalBookings: number,
  activityDetails: string,
): string {
  return [
    `${ACTIVITY_AVAILABILITY_SLACK_EMOJI.dateSection} ${dayLabel} (${dateLabel})`,
    `${ACTIVITY_AVAILABILITY_SLACK_EMOJI.bookings} Total Bookings: ${totalBookings}`,
    '',
    activityDetails,
  ].join('\n');
}

export function formatActivityAvailabilityFooter(): string {
  return `${ACTIVITY_AVAILABILITY_SLACK_EMOJI.generatedAutomatically} Generated Automatically`;
}

export function formatActivityAvailabilityFullReport(input: {
  propertyName: string;
  todayDate: string;
  todayTotalBookings: number;
  todayActivityDetails: string;
  tomorrowDate: string;
  tomorrowTotalBookings: number;
  tomorrowActivityDetails: string;
}): string {
  return [
    formatActivityAvailabilityReportTitle(),
    '',
    formatActivityAvailabilityPropertyLine(input.propertyName),
    '',
    REPORT_DIVIDER,
    '',
    formatActivityAvailabilityDaySection(
      'TODAY',
      input.todayDate,
      input.todayTotalBookings,
      input.todayActivityDetails,
    ),
    '',
    REPORT_DIVIDER,
    '',
    formatActivityAvailabilityDaySection(
      'TOMORROW',
      input.tomorrowDate,
      input.tomorrowTotalBookings,
      input.tomorrowActivityDetails,
    ),
    '',
    REPORT_DIVIDER,
    '',
    formatActivityAvailabilityFooter(),
  ].join('\n');
}

export function formatActivityAvailabilityActivitySection(
  activityName: string,
  slotLines: string[],
): string {
  return `${formatActivityAvailabilityActivityHeader(activityName)}\n${slotLines.join('\n')}`;
}

export function formatActivityAvailabilitySlotLine(
  time: string,
  booked: number,
  capacity: number,
): string {
  const bookings = `${ACTIVITY_AVAILABILITY_SLACK_EMOJI.bookings} ${booked} Bookings`;

  if (capacity === -1) {
    return `• ${time} → ${bookings} | ${ACTIVITY_AVAILABILITY_SLACK_EMOJI.available} Unlimited`;
  }

  const available = Math.max(0, capacity - booked);

  if (available === 0) {
    return `• ${time} → ${bookings} | ${ACTIVITY_AVAILABILITY_SLACK_EMOJI.full} FULL`;
  }

  if (isLimitedAvailability(capacity, available)) {
    return `• ${time} → ${bookings} | ${ACTIVITY_AVAILABILITY_SLACK_EMOJI.limited} Limited`;
  }

  return `• ${time} → ${bookings} | ${ACTIVITY_AVAILABILITY_SLACK_EMOJI.available} ${available} Available`;
}
