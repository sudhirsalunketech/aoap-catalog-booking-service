import {
  clockToMinutes,
  formatYmd,
  getZonedClock,
  shouldSendActivityAvailabilityNow,
} from './activity-availability-schedule.helper';

describe('activity-availability-schedule.helper', () => {
  const timezone = 'America/Chicago';

  it('parses clock strings to minutes', () => {
    expect(clockToMinutes('09:30:00')).toBe(570);
    expect(clockToMinutes('06:00')).toBe(360);
    expect(clockToMinutes('invalid')).toBeNull();
  });

  it('sends inside the 3-hour window before first slot', () => {
    const now = new Date('2026-07-02T11:30:00.000Z'); // 06:30 CDT
    expect(
      shouldSendActivityAvailabilityNow({
        now,
        timezone,
        earliestSlotStartTime: '09:30:00',
        leadHours: 3,
      }),
    ).toBe(true);
  });

  it('does not send after first slot has started', () => {
    const now = new Date('2026-07-02T14:30:00.000Z'); // 09:30 CDT
    expect(
      shouldSendActivityAvailabilityNow({
        now,
        timezone,
        earliestSlotStartTime: '09:30:00',
        leadHours: 3,
      }),
    ).toBe(false);
  });

  it('does not send before the lead window opens', () => {
    const now = new Date('2026-07-02T10:00:00.000Z'); // 05:00 CDT
    expect(
      shouldSendActivityAvailabilityNow({
        now,
        timezone,
        earliestSlotStartTime: '09:00:00',
        leadHours: 3,
      }),
    ).toBe(false);
  });

  it('formats ymd from zoned clock', () => {
    const clock = getZonedClock(new Date('2026-07-02T15:00:00.000Z'), timezone);
    expect(formatYmd(clock)).toMatch(/^2026-07-02$/);
  });
});
