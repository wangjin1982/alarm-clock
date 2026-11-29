import { useState, useEffect } from 'react';

export interface Settings {
  nickname: string;
  notifications: boolean;
  soundEnabled: boolean;
  alwaysOnTop: boolean;
  theme: string;
};

export const THEME_IDS = ['jinger', 'jinger-light', 'midnight', 'forest', 'ocean', 'sunset', 'mist', 'azure'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

const defaultSettings: Settings = {
  nickname: '',
  notifications: true,
  soundEnabled: true,
  alwaysOnTop: false,
  theme: 'jinger',
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loaded, setLoaded] = useState(false);

  // 从 localStorage 加载设置
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('alarm-clock-settings');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          const merged = { ...defaultSettings, ...parsed };
          // 主题值需校验，防止 localStorage 被改出非法值
          setSettings({
            ...merged,
            theme: (THEME_IDS as readonly string[]).includes(merged.theme)
              ? merged.theme
              : defaultSettings.theme,
          });
        } catch {
          // 解析失败使用默认值
        }
      }
      setLoaded(true);
    }
  }, []);

  // 保存到 localStorage
  useEffect(() => {
    if (loaded && typeof window !== 'undefined') {
      localStorage.setItem('alarm-clock-settings', JSON.stringify(settings));
    }
  }, [settings, loaded]);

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
