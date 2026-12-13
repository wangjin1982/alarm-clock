import { invoke, isTauri } from '@tauri-apps/api/core';
import { IS_ANDROID_NATIVE } from './announcement';

// Android 原生到点提醒：经 Rust 命令 → JNI → AlarmManager。
// 动机：WebView 在后台被节流/冻结，前端定时器不可靠，闹钟类提醒必须交给系统。

export interface NativeAlarmRequest {
  requestId: string;
  /** 目标时刻（毫秒时间戳，绝对时间） */
  triggerAtMs: number;
  /** alarm=每日闹钟（响完由原生续订明天）；phase=一次性（番茄/倒计时） */
  kind?: 'alarm' | 'phase';
  title: string;
  body: string;
  speak?: string;
  sound?: boolean;
  notify?: boolean;
}

/** 今天该时刻已过则排明天（本地时区，毫秒时间戳） */
export function computeNextAlarmTrigger(hour: number, minute: number, now: number): number {
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  if (target.getTime() <= now) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

export async function scheduleNativeAlarm(request: NativeAlarmRequest): Promise<void> {
  if (!isTauri() || !IS_ANDROID_NATIVE) {
    return;
  }

  await invoke('schedule_native_alarm', { request }).catch((error) => {
    console.error('原生闹钟调度失败:', error);
  });
}

export async function cancelNativeAlarm(requestId: string): Promise<void> {
  if (!isTauri() || !IS_ANDROID_NATIVE) {
    return;
  }

  await invoke('cancel_native_alarm', { requestId }).catch((error) => {
    console.error('取消原生闹钟失败:', error);
  });
}
