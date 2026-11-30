import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Settings, X, GripHorizontal, Minus, User, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { PomodoroTimer } from './components/PomodoroTimer';
import { DigitalClock } from './components/DigitalClock';
import { CountdownWidget } from './components/CountdownWidget';
import { CoursesWidget } from './components/CoursesWidget';
import { WeatherCard } from './components/WeatherCard';
import type { WeatherSummary } from './components/WeatherCard';
import { PlanWidget } from './components/PlanWidget';
import { MusicPane } from './components/MusicPane';
import { RoutePane } from './components/RoutePane';
import { AlarmWidget } from './components/AlarmWidget';
import { JingerLogo } from './components/JingerLogo';
import { useSettings } from './hooks/useSettings';
import { usePomodoro } from './hooks/usePomodoro';
import { usePlan } from './hooks/usePlan';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauri } from '@tauri-apps/api/core';

type SectionKey = 'courses' | 'countdown' | 'weather' | 'pomodoro' | 'plan' | 'alarm';

const SECTION_KEYS: SectionKey[] = ['courses', 'countdown', 'weather', 'pomodoro', 'plan', 'alarm'];

type RightTab = 'music' | 'route';

const EXPANDED_SECTION_KEY = 'alarm-clock-expanded-section';

// 皮肤已收敛为唯一「晨雾白」（见 index.css :root），不再提供主题切换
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
    const saved = localStorage.getItem(EXPANDED_SECTION_KEY) as SectionKey | null;
    return saved && SECTION_KEYS.includes(saved) ? saved : null;
  });
  const [weatherSummary, setWeatherSummary] = useState<WeatherSummary | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>(() =>
    localStorage.getItem('jinger.righttab') === 'route' ? 'route' : 'music',
  );
  // 右区可收合（用户拍板 2026-11-30）：默认收起，点开显示、再点收起。
  // 收起用 display:none 而非卸载——外链歌单/本地音乐继续播放不受影响。
  const [rightOpen, setRightOpen] = useState(() => localStorage.getItem('jinger.rightopen') === '1');

  const toggleRightOpen = useCallback(() => {
    setRightOpen(prev => {
      const next = !prev;
      try {
        localStorage.setItem('jinger.rightopen', next ? '1' : '0');
      } catch {
        // 存储不可用时仅本次会话生效
      }
      return next;
    });
  }, []);

  const switchRightTab = useCallback((tab: RightTab) => {
    setRightTab(tab);
    try {
      localStorage.setItem('jinger.righttab', tab);
    } catch {
      // 存储不可用时仅本次会话生效
    }
  }, []);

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
  const plan = usePlan();
  const countdownApiRef = useRef<{ startAt: (label: string, targetTs: number) => void } | null>(null);

  // 番茄挂靠（FR-8）：每完成一轮专注，把 25 分钟累计到选中任务名下
  const prevSessionsRef = useRef(pomodoro.completedSessions);
  useEffect(() => {
    const prev = prevSessionsRef.current;
    prevSessionsRef.current = pomodoro.completedSessions;
    if (!selectedTaskId || pomodoro.completedSessions <= prev) {
      return;
    }
    const delta = pomodoro.completedSessions - prev;
    for (let i = 0; i < delta; i++) {
      plan.focus(selectedTaskId, 25);
    }
  }, [pomodoro.completedSessions, selectedTaskId, plan]);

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

  const [confirmExit, setConfirmExit] = useState(false);

  // 关闭防误触：第一次点红点显示内联确认条（4 秒后自动复位），再点才真正退出。
  // 进行中的倒计时/番茄提醒会随进程退出而失效（04 §2 T 层、NFR-5）。
  const closeWindow = useCallback(async () => {
    try {
      const appWindow = await getAppWindow();
      if (!appWindow) {
        return;
      }
      if (!confirmExit) {
        setConfirmExit(true);
        window.setTimeout(() => setConfirmExit(false), 4000);
        return;
      }
      await appWindow.destroy();
    } catch (e) {
      console.error('关闭失败:', e);
    }
  }, [getAppWindow, confirmExit]);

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
    <div className="flex h-full w-full select-none gap-4 p-4">
      {/* 左列：工作卡（紧凑）；右侧整块留给音乐区（用户拍板 2026-11-30） */}
      <div className="flex h-full w-[400px] shrink-0 flex-col">
      <div
        className="mb-3 flex items-center justify-between rounded-2xl bg-white/5 px-3 py-2 transition-colors cursor-move"
        data-tauri-drag-region
        onMouseDown={() => void startDraggingWindow()}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 group">
            <>
              <button
                onClick={() => void closeWindow()}
                onMouseDown={stopDragPropagation}
                className="w-3 h-3 rounded-full bg-[#ff5f57] border border-[#e0443e] hover:brightness-90 transition-all flex items-center justify-center group-hover:scale-110"
                title={confirmExit ? '再点一次确认退出' : '关闭'}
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
            onClick={toggleRightOpen}
            onMouseDown={stopDragPropagation}
            title={rightOpen ? '收起右侧区' : '展开右侧区（音乐/路线）'}
          >
            {rightOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
          </button>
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

          <CoursesWidget
            expanded={expandedSection === 'courses'}
            onToggle={() => toggleSection('courses')}
            onStartCountdown={(label, targetTs) => countdownApiRef.current?.startAt(label, targetTs)}
          />

          <CountdownWidget
            nickname={settings.nickname}
            notificationsEnabled={settings.notifications}
            soundEnabled={settings.soundEnabled}
            expanded={expandedSection === 'countdown'}
            onToggle={() => toggleSection('countdown')}
            apiRef={countdownApiRef}
          />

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

          <WeatherCard
            nickname={settings.nickname}
            notificationsEnabled={settings.notifications}
            soundEnabled={settings.soundEnabled}
            expanded={expandedSection === 'weather'}
            onToggle={() => toggleSection('weather')}
            onSummaryChange={setWeatherSummary}
          />

          <PlanWidget
            plan={plan.plan}
            selectedTaskId={selectedTaskId}
            onSelectTask={setSelectedTaskId}
            onAdd={plan.add}
            onToggle={plan.toggle}
            onRemove={plan.remove}
            expanded={expandedSection === 'plan'}
            onToggleCard={() => toggleSection('plan')}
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
        className="mb-1 mt-auto self-center text-slate-500 cursor-move"
        data-tauri-drag-region
        onMouseDown={() => void startDraggingWindow()}
      >
        <GripHorizontal size={20} />
      </div>
      </div>

      {/* 右区：音乐 / 路线 双标签；可收合（display:none 保持播放不断） */}
      <div className={`${rightOpen ? 'flex' : 'hidden'} h-full min-w-0 flex-1 flex-col gap-3`}>
        <div className="flex gap-2">
          {([
            { id: 'music' as RightTab, label: '🎵 音乐区' },
            { id: 'route' as RightTab, label: '🚶 路线区' },
          ]).map(tab => (
            <button
              key={tab.id}
              onClick={() => switchRightTab(tab.id)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                rightTab === tab.id
                  ? 'bg-tomato/20 text-tomato ring-1 ring-tomato/30'
                  : 'bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {rightTab === 'music' ? <MusicPane /> : <RoutePane />}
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
                  <span>网页版 dev（Jinger 陪课工作台）</span>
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
