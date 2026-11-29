import { describe, expect, test } from 'vitest';
import {
  courseEndTarget,
  matchToday,
  sortToday,
  toMinutes,
  validateCourse,
  type Course,
} from './courses';

// 2026-11-29 是周日（getDay=0）；2026-12-05 是周六（getDay=6）
const SUNDAY = new Date(2026, 10, 29);
const SATURDAY = new Date(2026, 11, 5);

const course = (over: Partial<Course> = {}): Course => ({
  id: 'c1',
  name: '钢琴课',
  weekday: [6],
  start: '10:00',
  end: '12:00',
  place: '',
  note: '',
  ...over,
});

describe('toMinutes', () => {
  test('解析 HH:MM 为分钟数', () => {
    expect(toMinutes('10:00')).toBe(600);
    expect(toMinutes('00:30')).toBe(30);
    expect(toMinutes('23:59')).toBe(1439);
  });

  test('非法格式返回 null', () => {
    expect(toMinutes('')).toBeNull();
    expect(toMinutes('10:0')).toBeNull();
    expect(toMinutes('25:00')).toBeNull();
    expect(toMinutes('abc')).toBeNull();
  });
});

describe('validateCourse', () => {
  test('合法课程通过', () => {
    expect(validateCourse(course())).toEqual([]);
  });

  test('结束必须晚于开始', () => {
    expect(validateCourse(course({ start: '12:00', end: '10:00' }))).toContain('endBeforeStart');
    expect(validateCourse(course({ start: '10:00', end: '10:00' }))).toContain('endBeforeStart');
  });

  test('名称不能为空', () => {
    expect(validateCourse(course({ name: '  ' }))).toContain('name');
  });

  test('至少选择一个上课日', () => {
    expect(validateCourse(course({ weekday: [] }))).toContain('weekday');
  });

  test('时间格式非法', () => {
    expect(validateCourse(course({ start: '9:0' }))).toContain('timeFormat');
    expect(validateCourse(course({ end: 'xx' }))).toContain('timeFormat');
  });
});

describe('matchToday', () => {
  test('周六课程匹配周六日期', () => {
    expect(matchToday(course({ weekday: [6] }), SATURDAY)).toBe(true);
  });

  test('周六课程不匹配周日', () => {
    expect(matchToday(course({ weekday: [6] }), SUNDAY)).toBe(false);
  });

  test('多选日期命中其一即匹配', () => {
    expect(matchToday(course({ weekday: [1, 6] }), SATURDAY)).toBe(true);
  });
});

describe('sortToday', () => {
  test('按开始时间升序', () => {
    const sorted = sortToday([
      course({ id: 'b', start: '14:00' }),
      course({ id: 'a', start: '08:30' }),
      course({ id: 'c', start: '10:00' }),
    ]);
    expect(sorted.map(c => c.id)).toEqual(['a', 'c', 'b']);
  });
});

describe('courseEndTarget', () => {
  test('当天课程未结束 → 返回今天结束时刻的时间戳', () => {
    const now = new Date(2026, 11, 5, 11, 0, 0).getTime(); // 周六 11:00
    const target = courseEndTarget(course(), now);
    expect(target).toBe(new Date(2026, 11, 5, 12, 0, 0).getTime());
  });

  test('课程已结束 → null', () => {
    const now = new Date(2026, 11, 5, 12, 30, 0).getTime();
    expect(courseEndTarget(course(), now)).toBeNull();
  });

  test('今天没有这门课 → null', () => {
    const now = new Date(2026, 10, 29, 11, 0, 0).getTime(); // 周日
    expect(courseEndTarget(course(), now)).toBeNull();
  });
});
