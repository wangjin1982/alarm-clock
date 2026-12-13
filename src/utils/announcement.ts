import { invoke, isTauri } from '@tauri-apps/api/core';

/** 安卓原生环境（Tauri + Android UA）：Web Notification 在安卓 WebView 里不可用 */
export const IS_ANDROID_NATIVE =
  isTauri() && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

export function playWebBeep(audio: HTMLAudioElement | null): void {
  if (!audio) {
    return;
  }

  audio.currentTime = 0;
  audio.play().catch(() => undefined);
}

export function canWebNotify(): boolean {
  return 'Notification' in window && Notification.permission === 'granted';
}

export function showWebNotification(title: string, body: string): void {
  if (!canWebNotify()) {
    return;
  }

  new Notification(title, { body, icon: '/favicon.svg' });
}

/** 按平台选通知通道：安卓走原生系统通知（横幅+可选语音），其余平台走 Web Notification */
export function notifyViaBestChannel(
  title: string,
  body: string,
  options: { speak?: string; sound?: boolean } = {},
): void {
  if (IS_ANDROID_NATIVE) {
    void invoke('notify_now', {
      title,
      body,
      speak: options.speak ?? '',
      sound: options.sound ?? false,
    }).catch(() => undefined);
    return;
  }

  showWebNotification(title, body);
}

export function speakChinese(text: string, rate = 0.85, pitch = 0.9): void {
  if (!('speechSynthesis' in window)) {
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = rate;
  utterance.pitch = pitch;

  const voices = window.speechSynthesis.getVoices();
  const zhVoice = voices.find(v =>
    v.lang.includes('zh') &&
    (v.name.includes('Ting') || v.name.includes('Yaoyao') || v.name.includes('Meijia') || v.name.includes('Female'))
  );

  if (zhVoice) {
    utterance.voice = zhVoice;
  }

  window.speechSynthesis.speak(utterance);
}
