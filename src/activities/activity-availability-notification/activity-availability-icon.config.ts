/** Default icon for activities not listed in ACTIVITY_AVAILABILITY_ICONS. */
export const DEFAULT_ACTIVITY_AVAILABILITY_ICON = '🎯';

/**
 * Known activity name → Unicode icon mapping.
 * Keys are display names; lookup is case-insensitive.
 * Add new entries here only — activity names are not hardcoded in formatters.
 */
export const ACTIVITY_AVAILABILITY_ICONS: Readonly<Record<string, string>> = {
  Archery: '🏹',
  'Fishing Charter': '🎣',
  'Gun Shooting': '🔫',
  'Guided Trail Ride': '🥾',
  'Night Trail Ride': '🌙',
  'RC Car Track': '🏁',
  'Racing Clinic': '🏎',
  'Toddler SxS': '🚙',
  'Axe Throwing': '🪓',
};
