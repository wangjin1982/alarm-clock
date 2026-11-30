import { describe, expect, test } from 'vitest';
import { lunarLine } from './lunar';

describe('lunarLine', () => {
  test('2026 春节（2月17日）→ 节日 + 正月初一', () => {
    expect(lunarLine(new Date(2026, 1, 17))).toBe('春节 · 正月');
  });

  test('2025 春节（1月29日）→ 春节', () => {
    expect(lunarLine(new Date(2025, 0, 29))).toBe('春节 · 正月');
  });

  test('2026 端午（6月19日）→ 端午节 · 五月初五', () => {
    expect(lunarLine(new Date(2026, 5, 19))).toBe('端午节 · 五月初五');
  });

  test('2026 中秋（9月25日）→ 中秋节 · 八月十五', () => {
    expect(lunarLine(new Date(2026, 8, 25))).toBe('中秋节 · 八月十五');
  });

  test('普通日 → 农历月日（2026-11-30）', () => {
    const line = lunarLine(new Date(2026, 10, 30));
    expect(line).toContain('月');
    expect(line).not.toContain('undefined');
  });

  test('节气日带节气名（2026-02-04 立春）', () => {
    expect(lunarLine(new Date(2026, 1, 4))).toContain('立春');
  });
});
