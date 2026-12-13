package com.alarmclock.desktop

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONObject

/**
 * 系统级精准闹钟：把到点动作交给 AlarmManager，WebView 冻结 / App 进程被杀都照样触发。
 * payload JSON：{requestId, triggerAtMs, kind, title, body, speak, sound, notify}
 */
object DidaAlarmScheduler {
  const val TAG = "DidaAlarm"
  const val EXTRA_PAYLOAD = "dida.payload"

  private fun requestCode(requestId: String): Int = requestId.hashCode()

  private fun buildPendingIntent(context: Context, payload: JSONObject): PendingIntent {
    val intent = Intent(context, DidaAlarmReceiver::class.java)
      .putExtra(EXTRA_PAYLOAD, payload.toString())
    return PendingIntent.getBroadcast(
      context,
      requestCode(payload.optString("requestId", "dida")),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  fun schedule(context: Context, payload: JSONObject) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val triggerAt = payload.optLong("triggerAtMs", 0L)
    if (triggerAt <= System.currentTimeMillis()) {
      Log.w(TAG, "skip past schedule: $triggerAt")
      return
    }

    val pendingIntent = buildPendingIntent(context, payload)
    val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()
    if (canExact) {
      alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
    } else {
      // 精准闹钟权限被关时退化为窗口闹钟（Doze 下也保证送达，最多延迟几分钟）
      alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
    }
    Log.d(TAG, "scheduled ${payload.optString("requestId")} at $triggerAt exact=$canExact")
  }

  fun cancel(context: Context, requestId: String) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pendingIntent = PendingIntent.getBroadcast(
      context,
      requestCode(requestId),
      Intent(context, DidaAlarmReceiver::class.java),
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
    )
    if (pendingIntent != null) {
      alarmManager.cancel(pendingIntent)
      Log.d(TAG, "canceled $requestId")
    }
  }

  /** MainActivity.didaSchedule 入口（Rust JNI 调用） */
  fun scheduleFromJson(context: Context, payload: String) {
    try {
      schedule(context, JSONObject(payload))
    } catch (e: Exception) {
      Log.w(TAG, "schedule failed: $e")
    }
  }
}
