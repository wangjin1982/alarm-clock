package com.alarmclock.desktop

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import org.json.JSONObject

/**
 * 到点提醒接收器（manifest 注册，进程被杀也能被 AlarmManager 拉起）：
 * 1. 发高优先级系统通知（横幅 + 通知音 + 震动，看视频时从屏幕顶部弹出）；
 * 2. 可选中文 TTS 语音播报；
 * 3. kind=alarm 的每日闹钟响完自动续订明天同一时刻。
 */
class DidaAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val payloadJson = intent.getStringExtra(DidaAlarmScheduler.EXTRA_PAYLOAD) ?: return
    val pendingResult = goAsync()
    Thread {
      try {
        val payload = JSONObject(payloadJson)
        if (payload.optBoolean("notify", true)) {
          DidaNotifier.post(context, payload.optString("title", "滴答滴"), payload.optString("body", ""))
        }
        if (payload.optBoolean("sound", true)) {
          val speak = payload.optString("speak", "").ifBlank { payload.optString("body", "") }
          DidaNotifier.speak(context, speak)
        }
        rearmDaily(context, payload)
      } catch (e: Exception) {
        Log.w(DidaNotifier.TAG, "alarm fire failed: $e")
      } finally {
        pendingResult.finish()
      }
    }.start()
  }

  /** 每日闹钟（kind=alarm）：响完自动排明天同一时刻，App 不在前台也不断档 */
  private fun rearmDaily(context: Context, payload: JSONObject) {
    if (payload.optString("kind", "") != "alarm") {
      return
    }
    val dayMs = 24L * 60 * 60 * 1000
    val next = JSONObject(payload.toString())
    next.put("triggerAtMs", payload.optLong("triggerAtMs", 0L) + dayMs)
    DidaAlarmScheduler.schedule(context, next)
  }
}
