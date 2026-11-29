import { describe, expect, test } from 'vitest';
import { currentLineIndex, parseLrc } from './lrc';

const SAMPLE = [
  '[ar:歌手]',
  '[ti:歌曲]',
  '[00:12.00]第一句',
  '[00:16.50]第二句',
  '[00:20]第三句',
  '[00:16.20][01:10.00]双时间戳句',
  '',
].join('\n');

describe('parseLrc', () => {
  test('解析时间戳与文本，按时间排序', () => {
    const lines = parseLrc(SAMPLE);
    expect(lines.map(l => l.text)).toEqual([
      '第一句',
      '双时间戳句',
      '第二句',
      '第三句',
      '双时间戳句',
    ]);
    expect(lines[0].time).toBe(12);
    expect(lines[1].time).toBeCloseTo(16.2, 5);
    expect(lines[4].time).toBe(70);
  });

  test('跳过元数据标签与空行', () => {
    expect(parseLrc(SAMPLE)).toHaveLength(5);
  });

  test('空内容 → 空数组', () => {
    expect(parseLrc('')).toEqual([]);
    expect(parseLrc('[ar:only-meta]')).toEqual([]);
  });
});

describe('currentLineIndex', () => {
  const lines = parseLrc(SAMPLE);

  test('第一句之前 → -1', () => {
    expect(currentLineIndex(lines, 5)).toBe(-1);
  });

  test('命中当前句（含起始时刻）', () => {
    expect(currentLineIndex(lines, 12)).toBe(0);
    expect(currentLineIndex(lines, 16.3)).toBe(1);
    expect(currentLineIndex(lines, 18)).toBe(2);
    expect(currentLineIndex(lines, 75)).toBe(4);
  });

  test('空歌词 → -1', () => {
    expect(currentLineIndex([], 10)).toBe(-1);
  });
});
