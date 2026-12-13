import { useEffect, useRef } from 'react';
import { IS_ANDROID_NATIVE } from '../utils/announcement';
import { cancelNativeAlarm, scheduleNativeAlarm } from '../utils/nativeAlert';
import type { JingerTask } from './useJingerTasks';

// Jinger 待办的到点提醒：把有截止日期的待办排进安卓系统闹钟（AlarmManager）。
// 为什么不用日历/前台定时器：WebView 在后台会被冻结,只有系统闹钟在锁屏/看视频时也照响。
// 只在安卓原生生效;电脑端没有这个概念。

/** 到期当天几点提醒（本地时间）。早上开工时间比较合适。 */
const REMIND_AT_HOUR = 9;

/** 「2026-12-20」→ 当天 9:00 的毫秒时间戳（本地时区）。解析失败返回 null。 */
export function dueReminderAt(dueDate: string | null, now: number): number | null {
  if (!dueDate) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate.trim());
  if (!m) return null;
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), REMIND_AT_HOUR, 0, 0, 0);
  const ts = at.getTime();
  // 已经过点的（今天 9 点已过 / 以前的日子）不排,免得一打开就一串闹钟
  return ts > now ? ts : null;
}

const requestIdOf = (taskId: string) => `jinger-task-${taskId}`;

/**
 * 为 Jinger 待办排好系统闹钟,并取消那些已经完成/消失的。
 * tasks 变化时重排（同 requestId 用 FLAG_UPDATE_CURRENT,重复排是幂等的）。
 */
export function useTaskAlarms(tasks: JingerTask[]): void {
  const scheduledRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!IS_ANDROID_NATIVE) return;

    const now = Date.now();
    const keep = new Set<string>();

    for (const task of tasks) {
      const triggerAt = dueReminderAt(task.due_date, now);
      if (triggerAt === null) continue;
      const requestId = requestIdOf(task.task_id);
      keep.add(requestId);
      if (scheduledRef.current.has(requestId)) continue; // 已经排过,不重复调
      void scheduleNativeAlarm({
        requestId,
        triggerAtMs: triggerAt,
        kind: 'phase', // 一次性;响完不续订（每日续订是 kind=alarm 的事）
        title: '待办提醒',
        body: task.title,
        speak: `待办提醒：${task.title}`,
        sound: true,
        notify: true,
      });
    }

    // 完成 / 被删掉的待办:把闹钟撤掉
    for (const requestId of scheduledRef.current) {
      if (!keep.has(requestId)) {
        void cancelNativeAlarm(requestId);
      }
    }
    scheduledRef.current = keep;
  }, [tasks]);
}
