package com.alarmclock.desktop

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * 滴答滴到点提醒的原生出口：高优先级系统通知（横幅 + 通知音 + 震动）+ 中文 TTS 语音。
 * 供 DidaAlarmReceiver（AlarmManager 到点）与 MainActivity.didaNotifyNow（即时通知）共用。
 */
object DidaNotifier {
  const val TAG = "DidaAlarm"
  const val CHANNEL_ID = "dida_alarms"

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (manager.getNotificationChannel(CHANNEL_ID) != null) {
      return
    }
    // IMPORTANCE_HIGH：横幅弹出（heads-up），看视频/其他应用在最前也能看到
    val channel = NotificationChannel(
      CHANNEL_ID,
      "滴答滴到点提醒",
      NotificationManager.IMPORTANCE_HIGH,
    )
    channel.description = "闹钟 / 倒计时 / 番茄钟到点提醒"
    channel.enableVibration(true)
    channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    manager.createNotificationChannel(channel)
  }

  private fun buildNotification(context: Context, title: String, body: String): Notification {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    val contentIntent = PendingIntent.getActivity(
      context,
      0,
      launch,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context).setPriority(Notification.PRIORITY_HIGH)
    }
    return builder
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(Notification.BigTextStyle().bigText(body))
      .setCategory(Notification.CATEGORY_ALARM)
      .setColor(Color.parseColor("#f97316"))
      .setContentIntent(contentIntent)
      .setAutoCancel(true)
      .setWhen(System.currentTimeMillis())
      .build()
  }

  fun post(context: Context, title: String, body: String) {
    ensureChannel(context)
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.notify(("dida-" + title + body).hashCode(), buildNotification(context, title, body))
  }

  /** 中文 TTS。供 goAsync 的广播线程调用；等待播完或超时（最长 ~14s）后释放引擎。 */
  fun speak(context: Context, text: String): Boolean {
    if (text.isBlank()) {
      return true
    }

    val latch = CountDownLatch(1)
    var ready = false
    var tts: TextToSpeech? = null
    try {
      tts = TextToSpeech(context.applicationContext) { status ->
        val canSpeak = status == TextToSpeech.SUCCESS && run {
          val set = tts?.setLanguage(Locale.SIMPLIFIED_CHINESE)
          set != TextToSpeech.LANG_MISSING_DATA && set != TextToSpeech.LANG_NOT_SUPPORTED
        }
        if (!canSpeak) {
          latch.countDown()
          return@TextToSpeech
        }
        ready = true
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(utteranceId: String?) {}
          override fun onDone(utteranceId: String?) {
            latch.countDown()
          }

          @Deprecated("Deprecated in Java")
          override fun onError(utteranceId: String?) {
            latch.countDown()
          }
        })
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, Bundle.EMPTY, "dida")
      }
    } catch (e: Exception) {
      Log.w(TAG, "TTS init failed: $e")
    }

    val finished = latch.await(14, TimeUnit.SECONDS)
    try {
      tts?.stop()
      tts?.shutdown()
    } catch (_: Exception) {
    }
    return finished && ready
  }

  /** 即时通知（下雨提醒等）：JSON payload {title, body, speak, sound} */
  fun notifyNow(context: Context, payload: String) {
    try {
      val json = JSONObject(payload)
      val title = json.optString("title", "滴答滴")
      val body = json.optString("body", "")
      post(context, title, body)
      if (json.optBoolean("sound", false)) {
        val speak = json.optString("speak", "").ifBlank { body }
        Thread { speak(context, speak) }.start()
      }
    } catch (e: Exception) {
      Log.w(TAG, "notifyNow failed: $e")
    }
  }
}
