import { describe, expect, test } from 'vitest';
import {
  detectNewRainSegment,
  findRainSegments,
  humanizeRain,
  type HourPoint,
} from './humanizeRain';

const HOUR = 3600_000;
// 2026-11-29 08:00 本地时间，hourAt(n) = 当天 08:00 + n 小时
const BASE = new Date(2026, 10, 29, 8, 0, 0).getTime();
const hourAt = (n: number): number => BASE + n * HOUR;

const hourly = (precips: number[]): HourPoint[] =>
  precips.map((precip, i) => ({ time: hourAt(i), precip }));

describe('findRainSegments', () => {
  test('无雨 → 空数组', () => {
    expect(findRainSegments(hourly([10, 20, 30, 0, 0, 0]))).toEqual([]);
  });

  test('连续 ≥2 小时 ≥50% 构成雨段', () => {
    const segs = findRainSegments(hourly([0, 60, 70, 65, 0, 0]));
    expect(segs).toHaveLength(1);
    expect(segs[0].startTime).toBe(hourAt(1));
    expect(segs[0].endTime).toBe(hourAt(4)); // 第一个干燥小时
    expect(segs[0].peakPrecip).toBe(70);
  });

  test('单个孤立高概率小时不算雨段', () => {
    expect(findRainSegments(hourly([0, 0, 80, 0, 0, 0]))).toEqual([]);
  });

  test('两段雨取各自区间', () => {
    const segs = findRainSegments(hourly([60, 60, 0, 80, 80, 0]));
    expect(segs).toHaveLength(2);
    expect(segs[1].startTime).toBe(hourAt(3));
  });
});

describe('humanizeRain', () => {
  test('无雨 → 常规摘要，不提"下雨"', () => {
    const line = humanizeRain(hourly([10, 20, 30, 20, 10, 10]), BASE);
    expect(line).not.toContain('下雨');
    expect(line).toContain('无明显降雨');
  });

  test('未来雨段：N 小时后下雨，M 小时后转阴', () => {
    const line = humanizeRain(hourly([0, 60, 80, 65, 0, 0]), BASE);
    expect(line).toContain('1 小时后（9 点）可能下雨（80%）');
    expect(line).toContain('4 小时后（12 点）转阴');
  });

  test('正在下雨：现在雨，X 小时后转阴', () => {
    const line = humanizeRain(hourly([70, 60, 0, 0, 0, 0]), BASE);
    expect(line).toContain('现在可能正在下雨（70%）');
    expect(line).toContain('2 小时后（10 点）转阴');
  });

  test('雨段贯穿整个预报窗口 → 只报开始不报转阴', () => {
    const line = humanizeRain(hourly([0, 60, 70, 80, 90, 60]), BASE);
    expect(line).toContain('可能下雨');
    expect(line).not.toContain('转阴');
  });
});

describe('detectNewRainSegment', () => {
  test('未来 2 小时内的新雨段 → 返回雨段起始时刻', () => {
    const start = detectNewRainSegment(null, hourly([0, 70, 70, 0, 0, 0]), BASE);
    expect(start).toBe(hourAt(1));
  });

  test('同一场雨已提醒过 → null（去重）', () => {
    const start = detectNewRainSegment(hourAt(1), hourly([0, 70, 70, 0, 0, 0]), BASE);
    expect(start).toBeNull();
  });

  test('雨段在 2 小时视野之外 → null', () => {
    const start = detectNewRainSegment(null, hourly([0, 0, 0, 0, 80, 80]), BASE);
    expect(start).toBeNull();
  });

  test('雨已开始且是已知雨段 → null', () => {
    expect(detectNewRainSegment(hourAt(0), hourly([70, 70, 0, 0, 0, 0]), BASE)).toBeNull();
  });
});
