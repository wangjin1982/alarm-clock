# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# 滴答滴到点提醒：JNI 按名反射调用 dida* 方法，防 R8 裁剪/改名
-keep class com.alarmclock.desktop.DidaAlarmReceiver { *; }
-keep class com.alarmclock.desktop.DidaAlarmScheduler { *; }
-keep class com.alarmclock.desktop.DidaNotifier { *; }
-keep class com.alarmclock.desktop.MainActivity {
  public void dida*(...);
}