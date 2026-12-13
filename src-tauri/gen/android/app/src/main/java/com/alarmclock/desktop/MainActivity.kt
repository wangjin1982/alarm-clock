package com.alarmclock.desktop

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.enableEdgeToEdge
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    requestNotificationPermissionIfNeeded()
    DidaNotifier.ensureChannel(this)
  }

  /** Android 13+ 通知运行时权限：首次启动弹一次系统授权框 */
  private fun requestNotificationPermissionIfNeeded() {
    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1001)
    }
  }

  // ── Rust JNI 入口（方法名与 lib.rs android_alert 模块保持一致）──

  /** 把到点动作交给系统 AlarmManager：{requestId, triggerAtMs, kind, title, body, speak, sound, notify} */
  fun didaSchedule(payload: String) = DidaAlarmScheduler.scheduleFromJson(this, payload)

  /** 取消已排定的原生提醒 */
  fun didaCancel(requestId: String) = DidaAlarmScheduler.cancel(this, requestId)

  /** 即时系统通知：{title, body, speak, sound} */
  fun didaNotifyNow(payload: String) = DidaNotifier.notifyNow(this, payload)
}
