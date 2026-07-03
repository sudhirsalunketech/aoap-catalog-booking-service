import { DEFAULT_ACTIVITY_AVAILABILITY_ICON } from './activity-availability-icon.config';
import {
  formatActivityAvailabilityActivityHeader,
  resolveActivityAvailabilityIcon,
} from './activity-availability-icon.helper';

describe('activity-availability-icon.helper', () => {
  it('returns mapped icons for known activities (case-insensitive)', () => {
    expect(resolveActivityAvailabilityIcon('Archery')).toBe('🏹');
    expect(resolveActivityAvailabilityIcon('fishing charter')).toBe('🎣');
    expect(resolveActivityAvailabilityIcon('  Gun Shooting  ')).toBe('🔫');
    expect(resolveActivityAvailabilityIcon('Guided Trail Ride')).toBe('🥾');
    expect(resolveActivityAvailabilityIcon('Night Trail Ride')).toBe('🌙');
    expect(resolveActivityAvailabilityIcon('RC Car Track')).toBe('🏁');
    expect(resolveActivityAvailabilityIcon('Racing Clinic')).toBe('🏎');
    expect(resolveActivityAvailabilityIcon('Toddler SxS')).toBe('🚙');
    expect(resolveActivityAvailabilityIcon('Axe Throwing')).toBe('🪓');
  });

  it('returns default icon for unknown activities without failing', () => {
    expect(resolveActivityAvailabilityIcon('Paintball')).toBe(
      DEFAULT_ACTIVITY_AVAILABILITY_ICON,
    );
    expect(resolveActivityAvailabilityIcon('Zipline')).toBe('🎯');
    expect(resolveActivityAvailabilityIcon('ATV Adventure')).toBe('🎯');
  });

  it('formats activity headers with mapped or default icons', () => {
    expect(formatActivityAvailabilityActivityHeader('Archery')).toBe(
      '🏹 Archery',
    );
    expect(formatActivityAvailabilityActivityHeader('Paintball')).toBe(
      '🎯 Paintball',
    );
    expect(formatActivityAvailabilityActivityHeader('Zipline')).toBe(
      '🎯 Zipline',
    );
  });
});
