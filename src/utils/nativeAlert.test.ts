import { describe, expect, it } from 'vitest';
import { computeNextAlarmTrigger } from './nativeAlert';

describe('computeNextAlarmTrigger', () => {
  // 用本地时区构造基准时刻，避免 CI 与真机时区差异
  const at = (h: number, m: number) => {
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };

  it('schedules today when the time is still ahead', () => {
    const now = at(7, 30);
    const expected = at(8, 0);
    expect(computeNextAlarmTrigger(8, 0, now)).toBe(expected);
  });

  it('rolls to tomorrow when the time has already passed', () => {
    const now = at(9, 0);
    const expected = at(8, 0) + 24 * 60 * 60 * 1000;
    expect(computeNextAlarmTrigger(8, 0, now)).toBe(expected);
  });

  it('rolls to tomorrow when the time is exactly now', () => {
    const now = at(8, 0);
    const expected = now + 24 * 60 * 60 * 1000;
    expect(computeNextAlarmTrigger(8, 0, now)).toBe(expected);
  });

  it('keeps midnight alarms on next midnight after passing', () => {
    const now = at(0, 1);
    const expected = at(0, 0) + 24 * 60 * 60 * 1000;
    expect(computeNextAlarmTrigger(0, 0, now)).toBe(expected);
  });
});
