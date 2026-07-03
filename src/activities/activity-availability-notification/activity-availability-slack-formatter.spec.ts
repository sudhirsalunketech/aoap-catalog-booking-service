import {
  ACTIVITY_AVAILABILITY_SLACK_EMOJI,
  formatActivityAvailabilityActivitySection,
  formatActivityAvailabilityDaySection,
  formatActivityAvailabilityFullReport,
  formatActivityAvailabilityPropertyLine,
  formatActivityAvailabilityReportTitle,
  formatActivityAvailabilitySlotLine,
  isLimitedAvailability,
} from './activity-availability-slack-formatter';

describe('activity-availability-slack-formatter', () => {
  it('uses Unicode emoji characters, not Slack shortcodes', () => {
    const available = formatActivityAvailabilitySlotLine('09:00 AM', 10, 25);
    const full = formatActivityAvailabilitySlotLine('11:00 AM', 20, 20);
    const unlimited = formatActivityAvailabilitySlotLine('09:30 AM', 3, -1);
    const limited = formatActivityAvailabilitySlotLine('02:00 PM', 8, 10);

    for (const line of [available, full, unlimited, limited]) {
      expect(line).toContain(ACTIVITY_AVAILABILITY_SLACK_EMOJI.bookings);
      expect(line).not.toMatch(/:[a-z0-9_]+:/);
    }

    expect(available).toBe('• 09:00 AM → 👥 10 Bookings | 🟢 15 Available');
    expect(full).toBe('• 11:00 AM → 👥 20 Bookings | 🔴 FULL');
    expect(unlimited).toBe('• 09:30 AM → 👥 3 Bookings | 🟢 Unlimited');
    expect(limited).toBe('• 02:00 PM → 👥 8 Bookings | 🟡 Limited');
  });

  it('marks low remaining capacity as limited', () => {
    expect(isLimitedAvailability(10, 2)).toBe(true);
    expect(isLimitedAvailability(10, 3)).toBe(false);
    expect(isLimitedAvailability(4, 2)).toBe(true);
    expect(isLimitedAvailability(4, 3)).toBe(false);
  });

  it('formats activity sections using icon helper output', () => {
    expect(
      formatActivityAvailabilityActivitySection('Archery', [
        '• 09:00 AM → 👥 15 Bookings | 🟢 5 Available',
      ]),
    ).toBe('🏹 Archery\n• 09:00 AM → 👥 15 Bookings | 🟢 5 Available');

    expect(
      formatActivityAvailabilityActivitySection('Paintball', [
        '• 10:00 AM → 👥 5 Bookings | 🟢 3 Available',
      ]),
    ).toBe('🎯 Paintball\n• 10:00 AM → 👥 5 Bookings | 🟢 3 Available');
  });

  it('formats full report sections with Unicode report icons', () => {
    expect(formatActivityAvailabilityReportTitle()).toBe(
      '📅 Activity Availability Report',
    );
    expect(formatActivityAvailabilityPropertyLine('Odyssey Resort')).toBe(
      '🏕 Property: Odyssey Resort',
    );
    expect(
      formatActivityAvailabilityDaySection(
        'TODAY',
        '02-Jul-2026',
        20,
        '🏹 Archery\n• 09:00 AM → 👥 15 Bookings | 🟢 5 Available',
      ),
    ).toContain('📍 TODAY (02-Jul-2026)');
    expect(
      formatActivityAvailabilityDaySection(
        'TODAY',
        '02-Jul-2026',
        20,
        '🏹 Archery\n• 09:00 AM → 👥 15 Bookings | 🟢 5 Available',
      ),
    ).toContain('👥 Total Bookings: 20');
  });

  it('builds a complete Unicode report message', () => {
    const report = formatActivityAvailabilityFullReport({
      propertyName: 'Odyssey Resort',
      todayDate: '02-Jul-2026',
      todayTotalBookings: 20,
      todayActivityDetails:
        '🏹 Archery\n• 09:00 AM → 👥 15 Bookings | 🟢 5 Available',
      tomorrowDate: '03-Jul-2026',
      tomorrowTotalBookings: 10,
      tomorrowActivityDetails:
        '🎯 Paintball\n• 11:00 AM → 👥 5 Bookings | 🟢 3 Available',
    });

    expect(report).toContain('📅 Activity Availability Report');
    expect(report).toContain('🏕 Property: Odyssey Resort');
    expect(report).toContain('📍 TODAY (02-Jul-2026)');
    expect(report).toContain('📍 TOMORROW (03-Jul-2026)');
    expect(report).toContain('🎯 Paintball');
    expect(report).toContain('🤖 Generated Automatically');
    expect(report).not.toMatch(/:[a-z0-9_]+:/);
  });
});
