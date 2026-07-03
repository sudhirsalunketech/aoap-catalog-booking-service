import {
  ACTIVITY_AVAILABILITY_ICONS,
  DEFAULT_ACTIVITY_AVAILABILITY_ICON,
} from './activity-availability-icon.config';

function normalizeActivityName(activityName: string): string {
  return activityName.trim().toLowerCase().replace(/\s+/g, ' ');
}

const NORMALIZED_ACTIVITY_ICON_LOOKUP: Readonly<Record<string, string>> =
  Object.fromEntries(
    Object.entries(ACTIVITY_AVAILABILITY_ICONS).map(([name, icon]) => [
      normalizeActivityName(name),
      icon,
    ]),
  );

/**
 * Resolves the Unicode icon for an activity name.
 * Returns the mapped icon or DEFAULT_ACTIVITY_AVAILABILITY_ICON (🎯).
 */
export function resolveActivityAvailabilityIcon(activityName: string): string {
  const normalized = normalizeActivityName(activityName);
  if (!normalized) {
    return DEFAULT_ACTIVITY_AVAILABILITY_ICON;
  }
  return (
    NORMALIZED_ACTIVITY_ICON_LOOKUP[normalized] ??
    DEFAULT_ACTIVITY_AVAILABILITY_ICON
  );
}

/** Formats an activity header line, e.g. "🏹 Archery" or "🎯 Paintball". */
export function formatActivityAvailabilityActivityHeader(
  activityName: string,
): string {
  const name = activityName.trim() || 'Activity';
  return `${resolveActivityAvailabilityIcon(name)} ${name}`;
}
