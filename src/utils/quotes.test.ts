import { describe, expect, test } from 'vitest';
import { pickQuote, QUOTES } from './quotes';

describe('QUOTES', () => {
  test('金句库非空且每条都有正文与作者', () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(20);
    for (const q of QUOTES) {
      expect(q.text.trim().length).toBeGreaterThan(4);
      expect(q.author.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('pickQuote', () => {
  test('同一天返回同一句（稳定）', () => {
    const a = pickQuote('2026-11-30');
    const b = pickQuote('2026-11-30');
    expect(a).toEqual(b);
  });

  test('不同日期可能不同（覆盖多个索引）', () => {
    const used = new Set(Array.from({ length: 30 }, (_, i) => pickQuote(`2026-11-${(i + 1).toString().padStart(2, '0')}`).text));
    expect(used.size).toBeGreaterThan(1);
  });

  test('结果始终来自金句库', () => {
    for (let i = 0; i < 50; i++) {
      expect(QUOTES).toContain(pickQuote(`key-${i}`));
    }
  });
});
