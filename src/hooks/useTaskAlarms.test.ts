import { describe, expect, it } from 'vitest';
import { dueReminderAt } from './useTaskAlarms';

// 待办的到点提醒时间：到期当天 9:00（本地时区）。
// 关键行为：过点的不排（否则一打开 App 就一串闹钟）；解析不了的一律不排。

const at = (y: number, mo: number, d: number, h = 0) => new Date(y, mo - 1, d, h, 0, 0, 0).getTime();

describe('dueReminderAt', () => {
  it('未来的到期日 → 当天 9:00（本地时区）', () => {
    const now = at(2026, 12, 12, 8);
    expect(dueReminderAt('2026-12-20', now)).toBe(at(2026, 12, 20, 9));
  });

  it('当天但 9 点还没到 → 排今天 9:00', () => {
    const now = at(2026, 12, 12, 8);
    expect(dueReminderAt('2026-12-12', now)).toBe(at(2026, 12, 12, 9));
  });

  it('当天已过 9 点 → 不排（避免打开就响）', () => {
    const now = at(2026, 12, 12, 10);
    expect(dueReminderAt('2026-12-12', now)).toBeNull();
  });

  it('已经过期的日子 → 不排', () => {
    const now = at(2026, 12, 12, 10);
    expect(dueReminderAt('2026-12-01', now)).toBeNull();
  });

  it('没有截止日期 → 不排', () => {
    expect(dueReminderAt(null, at(2026, 12, 12, 8))).toBeNull();
  });

  it('格式不对 → 不排（不能因为坏数据崩）', () => {
    const now = at(2026, 12, 12, 8);
    expect(dueReminderAt('2026/12/20', now)).toBeNull();
    expect(dueReminderAt('下周三', now)).toBeNull();
    expect(dueReminderAt('', now)).toBeNull();
  });
});
