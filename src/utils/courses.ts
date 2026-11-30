// 课程表纯逻辑：匹配、排序、校验、倒计时目标时刻。
// 由 vitest 覆盖（courses.test.ts），hooks/组件只做薄壳。

export interface Course {
  id: string;
  name: string;
  /** 周期课程：上课日（周几，Date.getDay() 口径 0=周日…6=周六），可多选 */
  weekday: number[];
  /** "HH:MM" 24 小时制 */
  start: string;
  end: string;
  place?: string;
  note?: string;
  /** 临时课程（单次）："YYYY-MM-DD"；设置后按日期匹配，weekday 忽略 */
  date?: string;
}

const HHMM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function toMinutes(hhmm: string): number | null {
  const match = HHMM_PATTERN.exec(hhmm);
  if (!match) {
    return null;
  }

  return Number(match[1]) * 60 + Number(match[2]);
}

/** 返回错误编码列表；空数组 = 合法。编码：name / weekday / timeFormat / endBeforeStart / dateFormat */
export function validateCourse(course: Omit<Course, 'id'>): string[] {
  const errors: string[] = [];

  if (!course.name.trim()) {
    errors.push('name');
  }

  const periodic = Array.isArray(course.weekday) && course.weekday.length > 0;

  if (!periodic) {
    // 临时课程模式：必须提供合法日期
    if (!course.date || !DATE_PATTERN.test(course.date.trim())) {
      errors.push('dateFormat');
    }
  }

  const startMin = toMinutes(course.start);
  const endMin = toMinutes(course.end);
  if (startMin === null || endMin === null) {
    errors.push('timeFormat');
  } else if (endMin <= startMin) {
    errors.push('endBeforeStart');
  }

  return errors;
}

export function matchToday(course: Course, date: Date): boolean {
  if (course.date) {
    const key = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
    return course.date === key;
  }
  return course.weekday.includes(date.getDay());
}

export function sortToday(courses: Course[]): Course[] {
  return [...courses].sort((a, b) => {
    const aMin = toMinutes(a.start) ?? 0;
    const bMin = toMinutes(b.start) ?? 0;
    return aMin - bMin;
  });
}

/**
 * 「倒计时到下课」目标时刻：课程在今天且尚未结束时，返回今天 end 的毫秒时间戳；
 * 否则（非今天 / 已结束 / 时间非法）返回 null。
 */
export function courseEndTarget(course: Course, now: number): number | null {
  const date = new Date(now);
  if (!matchToday(course, date)) {
    return null;
  }

  const endMin = toMinutes(course.end);
  if (endMin === null) {
    return null;
  }

  const target = new Date(date);
  target.setHours(Math.floor(endMin / 60), endMin % 60, 0, 0);
  return target.getTime() > now ? target.getTime() : null;
}
