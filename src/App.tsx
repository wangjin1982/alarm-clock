import { useEffect, useState, useCallback, useMemo } from 'react';
import { Settings, X, GripHorizontal, Minus, User } from 'lucide-react';
import { PomodoroTimer } from './components/PomodoroTimer';
import { DigitalClock } from './components/DigitalClock';
import { CountdownWidget } from './components/CountdownWidget';
import { WeatherCard } from './components/WeatherCard';
import type { WeatherSummary } from './components/WeatherCard';
import { AlarmWidget } from './components/AlarmWidget';
import { JingerLogo } from './components/JingerLogo';
import { useSettings } from './hooks/useSettings';
import { Palette } from 'lucide-react';
import { usePomodoro } from './hooks/usePomodoro';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauri } from '@tauri-apps/api/core';

type SectionKey = 'pomodoro' | 'countdown' | 'weather' | 'alarm';

const EXPANDED_SECTION_KEY = 'alarm-clock-expanded-section';

// 皮肤预览渐变（与 index.css 中各主题的实际配色对应）
const THEME_OPTIONS: Array<{ id: string; name: string; preview: string }> = [
  { id: 'jinger', name: 'Jinger 墨', preview: 'linear-gradient(135deg, #0a0a0a, #f97316)' },
  { id: 'jinger-light', name: 'Jinger 纸', preview: 'linear-gradient(135deg, #ffffff, #f97316)' },
  { id: 'midnight', name: '深空', preview: 'linear-gradient(135deg, #0f172a, #334155)' },
  { id: 'forest', name: '森林', preview: 'linear-gradient(135deg, #0a1a13, #3e7a5a)' },
  { id: 'ocean', name: '深海', preview: 'linear-gradient(135deg, #071624, #2f6690)' },
  { id: 'sunset', name: '暮色', preview: 'linear-gradient(135deg, #1b1226, #7d4f96)' },
  { id: 'mist', name: '晨雾', preview: 'linear-gradient(135deg, #dde3ea, #f8fafc)' },
  { id: 'azure', name: '蔚蓝', preview: 'linear-gradient(135deg, #060e22, #2e6be4)' },
];

function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isTauriEnv] = useState(() => isTauri());
  const runtimeLabel = useMemo(() => {
    if (!isTauriEnv) {
      return 'Web 浏览器';
    }
    return /windows/i.test(navigator.userAgent) ? 'Windows 原生' : 'macOS 原生';
  }, [isTauriEnv]);
  const { settings, loaded, updateSetting, toggleSetting } = useSettings();

  const [expandedSection, setExpandedSection] = useState<SectionKey | null>(() => {
    const saved = localStorage.getItem(EXPANDED_SECTION_KEY);
    return saved === 'pomodoro' || saved === 'countdown' || saved === 'weather' || saved === 'alarm'
      ? saved
      : null;
  });
  const [weatherSummary, setWeatherSummary] = useState<WeatherSummary | null>(null);

  const toggleSection = useCallback((key: SectionKey) => {
    setExpandedSection(prev => {
      const next = prev === key ? null : key;
      localStorage.setItem(EXPANDED_SECTION_KEY, next ?? '');
      return next;
    });
  }, []);
  const pomodoro = usePomodoro({
    soundEnabled: settings.soundEnabled,
    notificationsEnabled: settings.notifications,
    nickname: settings.nickname,
  });

  const getAppWindow = useCallback(async () => {
    if (isTauriEnv) {
      return getCurrentWindow();
    }
    return null;
  }, [isTauriEnv]);

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (settings.theme === 'midnight') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = settings.theme;
    }
  }, [settings.theme]);

  const syncWindowState = useCallback(async () => {
    if (!isTauriEnv) {
      return;
    }

    try {
      const appWindow = await getAppWindow();
      if (!appWindow) {
        return;
      }

      await Promise.allSettled([
        appWindow.setAlwaysOnTop(settings.alwaysOnTop),
        appWindow.setResizable(true),
        appWindow.setClosable(true),
        appWindow.setMinimizable(true),
      ]);
    } catch (error) {
      console.error('同步窗口状态失败:', error);
    }
  }, [getAppWindow, isTauriEnv, settings.alwaysOnTop]);

  useEffect(() => {
    void syncWindowState();
  }, [syncWindowState]);

  const minimizeWindow = useCallback(async () => {
    try {
      const appWindow = await getAppWindow();
      if (appWindow) {
        await appWindow.minimize();
      }
    } catch (e) {
      console.error('最小化失败:', e);
    }
  }, [getAppWindow]);

  const closeWindow = useCallback(async () => {
    try {
      const appWindow = await getAppWindow();
      if (appWindow) {
        await appWindow.destroy();
      }
    } catch (e) {
      console.error('关闭失败:', e);
    }
  }, [getAppWindow]);

  const startDraggingWindow = useCallback(async () => {
    if (!isTauriEnv) {
      return;
    }

    try {
      const appWindow = await getAppWindow();
      await appWindow?.startDragging();
    } catch (error) {
      console.error('拖动窗口失败:', error);
    }
  }, [getAppWindow, isTauriEnv]);

  const stopDragPropagation = useCallback((event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
  }, []);

  if (!loaded) {
    return <div className="flex items-center justify-center h-full text-slate-400">加载中...</div>;
  }

  return (
    <div className="relative w-full h-full flex flex-col p-4 select-none">
      <div
        className="mb-3 flex items-center justify-between rounded-2xl bg-white/5 px-3 py-2 transition-colors cursor-move"
        data-tauri-drag-region
        onMouseDown={() => void startDraggingWindow()}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 group">
            <>
              <button 
                onClick={closeWindow}
                onMouseDown={stopDragPropagation}
                className="w-3 h-3 rounded-full bg-[#ff5f57] border border-[#e0443e] hover:brightness-90 transition-all flex items-center justify-center group-hover:scale-110"
                title="关闭"
              >
                <X size={8} className="opacity-0 group-hover:opacity-100 text-[#4d0000]" />
              </button>
              <button 
                onClick={minimizeWindow}
                onMouseDown={stopDragPropagation}
                className="w-3 h-3 rounded-full bg-[#febc2e] border border-[#d89e24] hover:brightness-90 transition-all flex items-center justify-center group-hover:scale-110"
                title="最小化"
              >
                <Minus size={8} className="opacity-0 group-hover:opacity-100 text-[#995700]" />
              </button>
              <div className="w-3 h-3 rounded-full bg-[#28c840] border border-[#1aab29]" />
            </>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <JingerLogo compact />
          <button 
            className="p-2 rounded-lg hover:bg-white/10 transition-colors text-slate-400"
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
            onMouseDown={stopDragPropagation}
          >
            <Settings size={18} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="flex flex-col gap-4">
          <DigitalClock weatherSummary={weatherSummary} />

          <PomodoroTimer
            mode={pomodoro.mode}
            formattedTime={pomodoro.formattedTime}
            isRunning={pomodoro.isRunning}
            progress={pomodoro.progress}
            start={pomodoro.start}
            pause={pomodoro.pause}
            reset={pomodoro.reset}
            skip={pomodoro.skip}
            expanded={expandedSection === 'pomodoro'}
            onToggle={() => toggleSection('pomodoro')}
          />

          <CountdownWidget
            nickname={settings.nickname}
            notificationsEnabled={settings.notifications}
            soundEnabled={settings.soundEnabled}
            expanded={expandedSection === 'countdown'}
            onToggle={() => toggleSection('countdown')}
          />

          <WeatherCard
            nickname={settings.nickname}
            notificationsEnabled={settings.notifications}
            soundEnabled={settings.soundEnabled}
            expanded={expandedSection === 'weather'}
            onToggle={() => toggleSection('weather')}
            onSummaryChange={setWeatherSummary}
          />

          <AlarmWidget
            nickname={settings.nickname}
            notificationsEnabled={settings.notifications}
            soundEnabled={settings.soundEnabled}
            expanded={expandedSection === 'alarm'}
            onToggle={() => toggleSection('alarm')}
          />
        </div>
      </div>

      <div 
        className="absolute bottom-2 left-1/2 -translate-x-1/2 text-slate-500 cursor-move"
        data-tauri-drag-region
        onMouseDown={() => void startDraggingWindow()}
      >
        <GripHorizontal size={20} />
      </div>

      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-2xl border border-white/10 w-full max-w-sm overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <h2 className="font-bold">设置</h2>
              <button 
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 rounded hover:bg-white/10 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 space-y-6">
              {/* 个性化设置 */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-slate-400 mb-2">
                  <User size={16} />
                  <span>个性化</span>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm text-slate-300">您的称呼</label>
                  <input
                    type="text"
                    value={settings.nickname}
                    onChange={(e) => updateSetting('nickname', e.target.value)}
                    placeholder="例如：金哥"
                    className="w-full px-3 py-2 bg-white/10 rounded-lg text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
                    maxLength={10}
                  />
                  <p className="text-xs text-slate-500">
                    设置后，语音播报时会先称呼您
                  </p>
                </div>
              </div>

              <div className="border-t border-white/10" />

              {/* 皮肤 */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-slate-400 mb-2">
                  <Palette size={16} />
                  <span>皮肤</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {THEME_OPTIONS.map(theme => (
                    <button
                      key={theme.id}
                      onClick={() => updateSetting('theme', theme.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 transition-all ${
                        settings.theme === theme.id
                          ? 'bg-white/10 ring-2 ring-sky-400'
                          : 'hover:bg-white/5'
                      }`}
                      title={theme.name}
                    >
                      <span
                        className="h-8 w-8 rounded-full border border-white/20 shadow-inner"
                        style={{ background: theme.preview }}
                      />
                      <span className="text-[11px] text-slate-300">{theme.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/10" />

              {/* 功能开关 */}
              <div className="space-y-3">
                <div className="text-sm text-slate-400 mb-2">功能设置</div>
                
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm">通知提醒</span>
                    <p className="text-xs text-slate-500">番茄钟和闹钟结束时通知</p>
                  </div>
                  <button 
                    onClick={() => toggleSetting('notifications')}
                    className={`w-10 h-5 rounded-full relative transition-colors ${
                      settings.notifications ? 'bg-sky-500' : 'bg-slate-600'
                    }`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      settings.notifications ? 'translate-x-5' : 'translate-x-0.5'
                    }`} />
                  </button>
                </div>
                
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm">声音提醒</span>
                    <p className="text-xs text-slate-500">语音播报和提示音</p>
                  </div>
                  <button 
                    onClick={() => toggleSetting('soundEnabled')}
                    className={`w-10 h-5 rounded-full relative transition-colors ${
                      settings.soundEnabled ? 'bg-sky-500' : 'bg-slate-600'
                    }`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      settings.soundEnabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm">总在最前</span>
                    <p className="text-xs text-slate-500">窗口始终置顶</p>
                  </div>
                  <button 
                    onClick={() => toggleSetting('alwaysOnTop')}
                    className={`w-10 h-5 rounded-full relative transition-colors ${
                      settings.alwaysOnTop ? 'bg-sky-500' : 'bg-slate-600'
                    }`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      settings.alwaysOnTop ? 'translate-x-5' : 'translate-x-0.5'
                    }`} />
                  </button>
                </div>
              </div>
              {/* 关于 */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>版本</span>
                  <span>v2.2.0</span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>运行环境</span>
                  <span>{runtimeLabel}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
