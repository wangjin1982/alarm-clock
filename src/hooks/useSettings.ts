import { useState, useEffect } from 'react';

export interface Settings {
  nickname: string;
  notifications: boolean;
  soundEnabled: boolean;
  alwaysOnTop: boolean;
  /** 高德 Web端(JS API) Key + 安全密钥：步行路线完整版（FR-5） */
  amapKey: string;
  amapSecurityCode: string;
  /** Jinger 云端地址（连不上就是没配，待办区显示去设置） */
  jingerBase: string;
  /** Jinger 长期访问凭证（在 Jinger 用户管理页生成，jinger_sk_ 开头） */
  jingerApiKey: string;
};

const defaultSettings: Settings = {
  nickname: '',
  notifications: true,
  soundEnabled: true,
  alwaysOnTop: false,
  amapKey: '',
  amapSecurityCode: '',
  jingerBase: 'https://111.229.209.247:8005',
  jingerApiKey: '',
}

function loadSettings(): Settings {
  if (typeof window === 'undefined') {
    return defaultSettings;
  }
  const saved = localStorage.getItem('alarm-clock-settings');
  if (!saved) {
    return defaultSettings;
  }
  try {
    const parsed = JSON.parse(saved);
    // 旧版本存档里的 theme 键在此处被自然丢弃（皮肤已收敛为唯一晨雾白）
    return { ...defaultSettings, ...parsed };
  } catch {
    return defaultSettings;
  }
}

export function useSettings() {
  // 同步初始化，避免首次渲染时 amapKey 等配置尚未加载导致定位错过高德逆地理
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const loaded = true;

  // 保存到 localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('alarm-clock-settings', JSON.stringify(settings));
    }
  }, [settings]);

  const updateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const toggleSetting = (key: keyof Settings) => {
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return {
    settings,
    loaded,
    updateSetting,
    toggleSetting,
  };
}
