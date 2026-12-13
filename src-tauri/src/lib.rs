use serde::{Deserialize, Serialize};
#[cfg(target_os = "macos")]
use std::ffi::{CStr, c_char};
#[cfg(target_os = "macos")]
use std::process::Command;
use std::{
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    thread,
    time::Duration,
};
#[cfg(target_os = "macos")]
use tauri::Manager;
use tauri::{AppHandle, Emitter, State};

#[cfg(target_os = "macos")]
unsafe extern "C" {
    fn alarm_clock_request_location_json(timeout_seconds: f64) -> *mut c_char;
    fn alarm_clock_free_c_string(value: *mut c_char);
}

#[derive(Clone, Default)]
struct PhaseScheduler {
    generation: Arc<AtomicU64>,
    // Android 原生取消用：记录最近一次排入 AlarmManager 的 requestId（两类调度各自单相位在跑）
    last_request_id: Arc<std::sync::Mutex<Option<String>>>,
}

impl PhaseScheduler {
    fn next_generation(&self) -> u64 {
        self.generation.fetch_add(1, Ordering::SeqCst) + 1
    }

    fn cancel(&self) {
        self.generation.fetch_add(1, Ordering::SeqCst);
    }

    fn is_current(&self, generation: u64) -> bool {
        self.generation.load(Ordering::SeqCst) == generation
    }

    fn set_last_request_id(&self, request_id: &str) {
        if let Ok(mut guard) = self.last_request_id.lock() {
            *guard = Some(request_id.to_string());
        }
    }

    fn take_last_request_id(&self) -> Option<String> {
        self.last_request_id
            .lock()
            .ok()
            .and_then(|mut guard| guard.take())
    }
}

#[derive(Clone, Default)]
struct PomodoroScheduler(PhaseScheduler);

#[derive(Clone, Default)]
struct CountdownScheduler(PhaseScheduler);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PomodoroScheduleRequest {
    phase_id: String,
    duration_seconds: u64,
    mode: PomodoroMode,
    nickname: Option<String>,
    speech_text: Option<String>,
    notification_body: Option<String>,
    sound_enabled: bool,
    notifications_enabled: bool,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct PomodoroFinishedPayload {
    phase_id: String,
    completed_mode: PomodoroMode,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CountdownScheduleRequest {
    phase_id: String,
    duration_seconds: u64,
    nickname: Option<String>,
    speech_text: Option<String>,
    notification_body: Option<String>,
    sound_enabled: bool,
    notifications_enabled: bool,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CountdownFinishedPayload {
    phase_id: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemLocationPayload {
    status: String,
    city: Option<String>,
    latitude: Option<f64>,
    longitude: Option<f64>,
    accuracy: Option<f64>,
    error: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum PomodoroMode {
    Work,
    Break,
}

impl PomodoroMode {
    fn notification_body(self, nickname: Option<&str>) -> String {
        let prefix = nickname
            .filter(|name| !name.trim().is_empty())
            .map(|name| format!("{name}，"))
            .unwrap_or_default();

        match self {
            PomodoroMode::Work => format!("{prefix}番茄时间到了，起来喝点水休息一下吧。"),
            PomodoroMode::Break => format!("{prefix}休息时间结束了，下一轮番茄钟已经准备好了。"),
        }
    }
}

#[cfg(target_os = "macos")]
fn escape_applescript_text(text: &str) -> String {
    text.replace('\\', "\\\\").replace('"', "\\\"")
}

#[cfg(target_os = "windows")]
fn escape_powershell_text(text: &str) -> String {
    text.replace('\'', "''")
}

#[cfg(target_os = "windows")]
mod windows {
    use std::process::{Command, Output};

    pub(super) const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    const BASE64_TABLE: &[u8; 64] =
        b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    fn base64_encode(input: &[u8]) -> String {
        let mut encoded = String::with_capacity((input.len() + 2) / 3 * 4);
        for chunk in input.chunks(3) {
            let first = chunk[0] as u32;
            let second = chunk.get(1).copied().unwrap_or(0) as u32;
            let third = chunk.get(2).copied().unwrap_or(0) as u32;
            let value = (first << 16) | (second << 8) | third;
            encoded.push(BASE64_TABLE[((value >> 18) & 0x3f) as usize] as char);
            encoded.push(BASE64_TABLE[((value >> 12) & 0x3f) as usize] as char);
            if chunk.len() > 1 {
                encoded.push(BASE64_TABLE[((value >> 6) & 0x3f) as usize] as char);
            } else {
                encoded.push('=');
            }
            if chunk.len() > 2 {
                encoded.push(BASE64_TABLE[(value & 0x3f) as usize] as char);
            } else {
                encoded.push('=');
            }
        }
        encoded
    }

    pub(super) fn run_powershell_script(script: &str) -> Option<Output> {
        use std::os::windows::process::CommandExt;

        let mut utf16_le = Vec::with_capacity(script.len() * 2);
        for unit in script.encode_utf16() {
            utf16_le.extend_from_slice(&unit.to_le_bytes());
        }

        Command::new("powershell")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-EncodedCommand",
                &base64_encode(&utf16_le),
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()
    }
}

fn speak_message(message: &str) {
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("say").arg(message).status();
    }

    #[cfg(target_os = "windows")]
    {
        let script = format!(
            "Add-Type -AssemblyName System.Speech; \
             $speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer; \
             $voice = $speaker.GetInstalledVoices() | Where-Object {{ $_.VoiceInfo.Culture.Name -like 'zh*' }} | Select-Object -First 1; \
             if ($voice) {{ $speaker.SelectVoice($voice.VoiceInfo.Name) }}; \
             $speaker.Speak('{}')",
            escape_powershell_text(message)
        );
        let _ = windows::run_powershell_script(&script);
    }
}

fn notify_message(title: &str, body: &str) {
    #[cfg(target_os = "macos")]
    {
        let script = format!(
            "display notification \"{}\" with title \"{}\"",
            escape_applescript_text(body),
            escape_applescript_text(title)
        );
        let _ = Command::new("osascript").args(["-e", &script]).status();
    }

    #[cfg(target_os = "windows")]
    {
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             Add-Type -AssemblyName System.Drawing; \
             $notify = New-Object System.Windows.Forms.NotifyIcon; \
             $notify.Icon = [System.Drawing.SystemIcons]::Information; \
             $notify.BalloonTipTitle = '{}'; \
             $notify.BalloonTipText = '{}'; \
             $notify.Visible = $true; \
             $notify.ShowBalloonTip(5000); \
             Start-Sleep -Seconds 6; \
             $notify.Dispose()",
            escape_powershell_text(title),
            escape_powershell_text(body)
        );
        let _ = windows::run_powershell_script(&script);
    }
}

fn deliver_phase_alert(
    notification_title: &str,
    fallback_body: String,
    speech_override: Option<&str>,
    notification_override: Option<&str>,
    sound_enabled: bool,
    notifications_enabled: bool,
) {
    // Android：通知/语音已由 AlarmManager 原生接收器在准点发出，这里只负责随后回传 finished 事件
    #[cfg(not(target_os = "android"))]
    {
        let notification_body = notification_override
            .map(str::to_string)
            .unwrap_or_else(|| fallback_body.clone());
        let speech_text = speech_override
            .map(str::to_string)
            .unwrap_or_else(|| notification_body.clone());

        if sound_enabled {
            speak_message(&speech_text);
        }

        if notifications_enabled {
            notify_message(notification_title, &notification_body);
        }
    }
    let _ = (
        notification_title,
        fallback_body,
        speech_override,
        notification_override,
        sound_enabled,
        notifications_enabled,
    );
}

#[tauri::command]
fn schedule_pomodoro_phase(
    app: AppHandle,
    scheduler: State<'_, PomodoroScheduler>,
    request: PomodoroScheduleRequest,
) {
    let clock = scheduler.inner().0.clone();
    let generation = clock.next_generation();

    // Android：把到点动作交给系统 AlarmManager（WebView 冻结/进程被杀也能准点提醒）
    #[cfg(target_os = "android")]
    {
        if request.sound_enabled || request.notifications_enabled {
            let body = request
                .notification_body
                .clone()
                .unwrap_or_else(|| request.mode.notification_body(request.nickname.as_deref()));
            let payload = serde_json::json!({
                "requestId": request.phase_id,
                "triggerAtMs": now_ms() + request.duration_seconds * 1000,
                "kind": "phase",
                "title": "番茄钟提醒",
                "body": body,
                "speak": body,
                "sound": request.sound_enabled,
                "notify": request.notifications_enabled,
            });
            scheduler.inner().0.set_last_request_id(&request.phase_id);
            if let Err(e) = android_alert::schedule(&payload.to_string()) {
                eprintln!("原生番茄提醒调度失败: {e}");
            }
        }
    }

    thread::spawn(move || {
        thread::sleep(Duration::from_secs(request.duration_seconds));

        if !clock.is_current(generation) {
            return;
        }

        let fallback_body = request.mode.notification_body(request.nickname.as_deref());
        deliver_phase_alert(
            "番茄钟提醒",
            fallback_body,
            request.speech_text.as_deref(),
            request.notification_body.as_deref(),
            request.sound_enabled,
            request.notifications_enabled,
        );

        let payload = PomodoroFinishedPayload {
            phase_id: request.phase_id,
            completed_mode: request.mode,
        };

        let _ = app.emit("pomodoro://finished", payload);
    });
}

#[tauri::command]
fn cancel_pomodoro_phase(scheduler: State<'_, PomodoroScheduler>) {
    scheduler.0.cancel();

    #[cfg(target_os = "android")]
    if let Some(request_id) = scheduler.0.take_last_request_id() {
        if let Err(e) = android_alert::cancel(&request_id) {
            eprintln!("取消原生番茄提醒失败: {e}");
        }
    }
}

#[tauri::command]
fn schedule_countdown_phase(
    app: AppHandle,
    scheduler: State<'_, CountdownScheduler>,
    request: CountdownScheduleRequest,
) {
    let clock = scheduler.inner().0.clone();
    let generation = clock.next_generation();

    // Android：把到点动作交给系统 AlarmManager（WebView 冻结/进程被杀也能准点提醒）
    #[cfg(target_os = "android")]
    {
        if request.sound_enabled || request.notifications_enabled {
            let prefix = request
                .nickname
                .as_deref()
                .filter(|name| !name.trim().is_empty())
                .map(|name| format!("{name}，"))
                .unwrap_or_default();
            let body = request
                .notification_body
                .clone()
                .unwrap_or_else(|| format!("{prefix}倒计时时间到了。"));
            let payload = serde_json::json!({
                "requestId": request.phase_id,
                "triggerAtMs": now_ms() + request.duration_seconds * 1000,
                "kind": "phase",
                "title": "倒计时提醒",
                "body": body,
                "speak": body,
                "sound": request.sound_enabled,
                "notify": request.notifications_enabled,
            });
            scheduler.inner().0.set_last_request_id(&request.phase_id);
            if let Err(e) = android_alert::schedule(&payload.to_string()) {
                eprintln!("原生倒计时提醒调度失败: {e}");
            }
        }
    }

    thread::spawn(move || {
        thread::sleep(Duration::from_secs(request.duration_seconds));

        if !clock.is_current(generation) {
            return;
        }

        let prefix = request
            .nickname
            .as_deref()
            .filter(|name| !name.trim().is_empty())
            .map(|name| format!("{name}，"))
            .unwrap_or_default();
        let fallback_body = format!("{prefix}倒计时时间到了。");
        deliver_phase_alert(
            "倒计时提醒",
            fallback_body,
            request.speech_text.as_deref(),
            request.notification_body.as_deref(),
            request.sound_enabled,
            request.notifications_enabled,
        );

        let payload = CountdownFinishedPayload {
            phase_id: request.phase_id,
        };

        let _ = app.emit("countdown://finished", payload);
    });
}

#[tauri::command]
fn cancel_countdown_phase(scheduler: State<'_, CountdownScheduler>) {
    scheduler.0.cancel();

    #[cfg(target_os = "android")]
    if let Some(request_id) = scheduler.0.take_last_request_id() {
        if let Err(e) = android_alert::cancel(&request_id) {
            eprintln!("取消原生倒计时提醒失败: {e}");
        }
    }
}

#[cfg(target_os = "windows")]
#[derive(Debug, Deserialize)]
struct WindowsLocationReport {
    status: String,
    latitude: Option<f64>,
    longitude: Option<f64>,
    accuracy: Option<f64>,
    #[serde(rename = "errorCode")]
    error_code: Option<String>,
}

#[cfg(target_os = "windows")]
fn request_windows_location() -> Result<SystemLocationPayload, String> {
    const SCRIPT: &str = "$ErrorActionPreference = 'Stop'; \
        Add-Type -AssemblyName System.Runtime.WindowsRuntime; \
        [void][Windows.Devices.Geolocation.Geolocator, Windows.Devices.Geolocation, ContentType=WindowsRuntime]; \
        $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1; \
        $report = { param($status, $fields) $output = @{ status = $status } + $fields; $output | ConvertTo-Json -Compress }; \
        try { \
            $accessMethod = $asTask.MakeGenericMethod([Windows.Devices.Geolocation.GeolocationAccessStatus]); \
            $accessTask = $accessMethod.Invoke($null, @([Windows.Devices.Geolocation.Geolocator]::RequestAccessAsync())); \
            $access = $accessTask.Result; \
            if ($access -eq 'Allowed') { \
                $locator = [Windows.Devices.Geolocation.Geolocator]::new(); \
                $positionMethod = $asTask.MakeGenericMethod([Windows.Devices.Geolocation.Geoposition]); \
                $positionTask = $positionMethod.Invoke($null, @($locator.GetGeopositionAsync())); \
                if ($positionTask.Wait(15000)) { \
                    $position = $positionTask.Result; \
                    $point = $position.Coordinate.Point.Position; \
                    & $report 'granted' @{ latitude = $point.Latitude; longitude = $point.Longitude; accuracy = $position.Coordinate.Accuracy } \
                } else { \
                    & $report 'unsupported' @{ errorCode = 'timeout' } \
                } \
            } elseif ($access -eq 'Denied') { \
                & $report 'denied' @{} \
            } else { \
                & $report 'services-disabled' @{} \
            } \
        } catch { \
            & $report 'unsupported' @{ errorCode = 'exception' } \
        }";

    let output = windows::run_powershell_script(SCRIPT)
        .ok_or_else(|| "无法启动 PowerShell 获取系统定位".to_string())?;

    if !output.status.success() {
        return Err("系统定位脚本执行失败".into());
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let report: WindowsLocationReport =
        serde_json::from_str(stdout.trim()).map_err(|error| format!("解析定位结果失败: {error}"))?;

    let error = match report.error_code.as_deref() {
        Some("timeout") => Some("系统定位超时，请稍后重试".to_string()),
        _ => Some("系统定位失败".to_string()),
    };

    Ok(SystemLocationPayload {
        status: report.status,
        city: None,
        latitude: report.latitude,
        longitude: report.longitude,
        accuracy: report.accuracy,
        error,
    })
}

#[tauri::command]
fn request_system_location() -> Result<SystemLocationPayload, String> {
    #[cfg(target_os = "macos")]
    unsafe {
        let raw = alarm_clock_request_location_json(15.0);
        if raw.is_null() {
            return Err("获取系统定位失败".into());
        }

        let json = CStr::from_ptr(raw).to_string_lossy().into_owned();
        alarm_clock_free_c_string(raw);

        serde_json::from_str(&json).map_err(|error| format!("解析定位结果失败: {error}"))
    }

    #[cfg(target_os = "windows")]
    {
        request_windows_location()
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        Err("当前平台暂不支持系统定位".into())
    }
}

// pad/安卓：Rust 侧直连国内 IP 接口拿省市（绕过 WebView 的 CORS 与 DNS 污染限制）。
// 注意用 http + 返回原始字节：pad 网络下 https 握手被干扰，且返回体为 GBK（reqwest 未开 charset 特性会乱码），交由前端 TextDecoder('gbk') 解码
#[tauri::command]
async fn ip_city() -> Result<Vec<u8>, String> {
    let bytes = reqwest::get("http://whois.pconline.com.cn/ipJson.jsp?json=true")
        .await
        .map_err(|e| e.to_string())?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;
    Ok(bytes.to_vec())
}

// ── 前端直调的原生提醒命令（闹钟列表 / 下雨提醒用；非安卓平台为兼容空实现）──

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NativeAlarmRequest {
    request_id: String,
    trigger_at_ms: u64,
    #[serde(default)]
    kind: Option<String>,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    speak: Option<String>,
    #[serde(default)]
    sound: Option<bool>,
}

#[tauri::command]
fn schedule_native_alarm(request: NativeAlarmRequest) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        if request.trigger_at_ms <= now_ms() {
            return Err("目标时刻已过期".into());
        }

        let payload = serde_json::json!({
            "requestId": request.request_id,
            "triggerAtMs": request.trigger_at_ms,
            "kind": request.kind.unwrap_or_else(|| "alarm".into()),
            "title": request.title.unwrap_or_else(|| "⏰ 滴答滴闹钟".into()),
            "body": request.body.unwrap_or_default(),
            "speak": request.speak.unwrap_or_default(),
            "sound": request.sound.unwrap_or(true),
            "notify": true,
        });
        android_alert::schedule(&payload.to_string())
    }

    #[cfg(not(target_os = "android"))]
    {
        let _ = request;
        Ok(())
    }
}

#[tauri::command]
fn cancel_native_alarm(request_id: String) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        android_alert::cancel(&request_id)
    }

    #[cfg(not(target_os = "android"))]
    {
        let _ = request_id;
        Ok(())
    }
}

#[tauri::command]
fn notify_now(title: String, body: String, speak: Option<String>, sound: Option<bool>) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        let payload = serde_json::json!({
            "title": title,
            "body": body,
            "speak": speak.unwrap_or_default(),
            "sound": sound.unwrap_or(false),
        });
        android_alert::notify_now(&payload.to_string())
    }

    #[cfg(not(target_os = "android"))]
    {
        notify_message(&title, &body);
        let _ = (speak, sound);
        Ok(())
    }
}

// ── Android 原生提醒桥：经 JNI 调 MainActivity 的 dida* 方法 → AlarmManager / 系统通知 ──
// 动机：WebView 在后台会被系统节流甚至冻结，前端 setInterval 不可靠；
// 到点动作交给 AlarmManager 后，即使进程被冻结/杀掉，系统也会准点拉起 DidaAlarmReceiver。
#[cfg(target_os = "android")]
mod android_alert {
    use jni::objects::{JObject, JValue};
    use jni::JavaVM;

    fn with_activity(
        f: impl FnOnce(&mut jni::JNIEnv, &JObject) -> jni::errors::Result<()>,
    ) -> Result<(), String> {
        let ctx = ndk_context::android_context();
        let vm = unsafe { JavaVM::from_raw(ctx.vm().cast()) }
            .map_err(|e| format!("获取 JavaVM 失败: {e}"))?;
        let mut guard = vm.attach_current_thread().map_err(|e| format!("附加 JVM 线程失败: {e}"))?;
        // SAFETY: ctx.context() 是 Tauri 持有的 MainActivity 全局引用，仅在本调用内借用
        let activity = unsafe { JObject::from_raw(ctx.context().cast()) };
        f(&mut guard, &activity).map_err(|e| format!("JNI 调用失败: {e}"))
    }

    pub fn schedule(payload_json: &str) -> Result<(), String> {
        with_activity(|env, activity| {
            let payload = env.new_string(payload_json)?;
            env.call_method(
                activity,
                "didaSchedule",
                "(Ljava/lang/String;)V",
                &[JValue::Object(&payload)],
            )?;
            Ok(())
        })
    }

    pub fn cancel(request_id: &str) -> Result<(), String> {
        with_activity(|env, activity| {
            let id = env.new_string(request_id)?;
            env.call_method(
                activity,
                "didaCancel",
                "(Ljava/lang/String;)V",
                &[JValue::Object(&id)],
            )?;
            Ok(())
        })
    }

    pub fn notify_now(payload_json: &str) -> Result<(), String> {
        with_activity(|env, activity| {
            let payload = env.new_string(payload_json)?;
            env.call_method(
                activity,
                "didaNotifyNow",
                "(Ljava/lang/String;)V",
                &[JValue::Object(&payload)],
            )?;
            Ok(())
        })
    }
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

// 把工作台状态写出给桌面小组件读（%APPDATA%\DidaWorkspace\workspace-state.json）。
// 桌面组件是独立进程，读不到 WebView 的 localStorage，只能靠这个文件做单向同步。
#[tauri::command]
fn save_workspace_state(json: String) -> Result<(), String> {
    let base = std::env::var("APPDATA").map_err(|e| format!("读取 APPDATA 失败: {e}"))?;
    let dir = std::path::Path::new(&base).join("DidaWorkspace");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建同步目录失败: {e}"))?;
    std::fs::write(dir.join("workspace-state.json"), json)
        .map_err(|e| format!("写入工作台状态失败: {e}"))?;
    Ok(())
}

// 桌面小组件反向命令：本机 HTTP 通道。
// 为什么不走文件：实测本机安全策略禁止小组件 exe 在 %APPDATA% 创建新文件（UnauthorizedAccessException），
// 但主程序（Tauri/Rust）可以写。所以主程序起一个仅监听 127.0.0.1 的小服务，
// 端口+令牌写进组件可读的 command-endpoint.txt，组件 POST /command 即可。
#[cfg(target_os = "windows")]
fn spawn_workspace_command_server(app: tauri::AppHandle) {
    use std::io::{BufRead, BufReader, Read, Write};
    use tauri::Emitter;

    std::thread::spawn(move || {
        let Ok(listener) = std::net::TcpListener::bind("127.0.0.1:0") else {
            eprintln!("桌面组件命令服务启动失败：无法绑定本地端口");
            return;
        };
        let Ok(port) = listener.local_addr().map(|addr| addr.port()) else {
            return;
        };

        // 一次性令牌：防止本机其它进程随意注入命令
        let token = format!(
            "{:016x}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        );

        let Ok(base) = std::env::var("APPDATA") else { return };
        let dir = std::path::Path::new(&base).join("DidaWorkspace");
        if std::fs::create_dir_all(&dir).is_err() {
            return;
        }
        let endpoint_file = dir.join("command-endpoint.txt");
        if std::fs::write(&endpoint_file, format!("{port}\n{token}")).is_err() {
            eprintln!("桌面组件命令端点文件写入失败");
            return;
        }

        for stream in listener.incoming().flatten() {
            let app = app.clone();
            let token = token.clone();
            std::thread::spawn(move || {
                let Ok(mut writer) = stream.try_clone() else { return };
                let mut reader = BufReader::new(stream);

                let mut request_line = String::new();
                if reader.read_line(&mut request_line).is_err() || !request_line.starts_with("POST /command") {
                    return;
                }

                let mut content_length = 0usize;
                let mut token_ok = false;
                loop {
                    let mut header = String::new();
                    if reader.read_line(&mut header).is_err() {
                        return;
                    }
                    let header = header.trim();
                    if header.is_empty() {
                        break;
                    }
                    let lower = header.to_ascii_lowercase();
                    if let Some(value) = lower.strip_prefix("content-length:") {
                        content_length = value.trim().parse().unwrap_or(0);
                    }
                    if let Some(value) = lower.strip_prefix("x-token:") {
                        token_ok = value.trim() == token;
                    }
                }

                if !token_ok || content_length == 0 || content_length > 64 * 1024 {
                    let _ = writer.write_all(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                    return;
                }

                let mut body = vec![0u8; content_length];
                if reader.read_exact(&mut body).is_err() {
                    return;
                }
                let body = String::from_utf8_lossy(&body).to_string();
                let _ = app.emit("workspace://command", body);
                let _ = writer.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok");
            });
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .manage(PomodoroScheduler::default())
        .manage(CountdownScheduler::default())
        .invoke_handler(tauri::generate_handler![
            schedule_pomodoro_phase,
            cancel_pomodoro_phase,
            schedule_countdown_phase,
            cancel_countdown_phase,
            request_system_location,
            ip_city,
            schedule_native_alarm,
            cancel_native_alarm,
            notify_now,
            save_workspace_state
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                if let Some(window) = app.get_webview_window("main") {
                    window.set_title("滴答滴").ok();
                }
            }

            // 网易云完整版：随应用拉起本地 API 服务（安装包内打包的 server/ 资源）
            #[cfg(target_os = "windows")]
            spawn_netease_server(app.handle().clone());

            // 桌面小组件的反向命令通道：本地 HTTP 服务 + 端点文件
            #[cfg(target_os = "windows")]
            spawn_workspace_command_server(app.handle().clone());

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application");

    app.run(|_handle, event| {
        if let tauri::RunEvent::Exit = event {
            kill_netease_server();
        }
    });
}

// ── 网易云完整版本地服务（Windows；安装版从资源目录拉起，dev 模式由 启动工作台.bat 负责）──

#[cfg(target_os = "windows")]
static NETEASE_CHILD: std::sync::Mutex<Option<std::process::Child>> = std::sync::Mutex::new(None);

#[cfg(target_os = "windows")]
fn spawn_netease_server(app: tauri::AppHandle) {
    use std::os::windows::process::CommandExt;
    use tauri::Manager;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let dir = match app.path().resource_dir() {
        Ok(d) => d.join("resources").join("server"),
        Err(_) => return,
    };

    // dev 模式没有打包资源，交给 启动工作台.bat 处理
    if !dir.join("index.js").exists() {
        return;
    }

    match std::process::Command::new("node")
        .arg("index.js")
        .current_dir(&dir)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
    {
        Ok(child) => {
            if let Ok(mut guard) = NETEASE_CHILD.lock() {
                *guard = Some(child);
            }
        }
        Err(_) => {
            // 无 node 环境：前端「网易云账号」页已有未启动提示
        }
    }
}

#[cfg(target_os = "windows")]
fn kill_netease_server() {
    if let Ok(mut guard) = NETEASE_CHILD.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn kill_netease_server() {}
