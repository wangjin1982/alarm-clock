import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Settings, X, GripHorizontal, Minus, User, PanelRightClose, PanelRightOpen,
  CalendarDays, Hourglass, Brain, Cloud, ListTodo, BellRing, Footprints, Disc3, Trash2,
} from 'lucide-react';
import { DigitalClock } from './components/DigitalClock';
import { FeatureRow } from './components/FeatureRow';
import { CoursesDetail } from './components/details/CoursesDetail';
import { CountdownDetail } from './components/details/CountdownDetail';
import { PomodoroDetail } from './components/details/PomodoroDetail';
import { WeatherDetail } from './components/details/WeatherDetail';
import type { WeatherSummary } from './components/details/WeatherDetail';
import { PlanDetail } from './components/details/PlanDetail';
import { AlarmDetail } from './components/details/AlarmDetail';
import { MusicPane } from './components/MusicPane';
import { RoutePane } from './components/RoutePane';
import { JingerLogo } from './components/JingerLogo';
import { useSettings } from './hooks/useSettings';
import { usePomodoro } from './hooks/usePomodoro';
import { usePlan } from './hooks/usePlan';
import { useJingerTasks } from './hooks/useJingerTasks';
import { useTaskAlarms } from './hooks/useTaskAlarms';
import { useCourses } from './hooks/useCourses';
import { useCountdown } from './hooks/useCountdown';
import { courseEndTarget, matchToday, sortToday } from './utils/courses';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { WeatherAlarm } from './hooks/useWeather';

// IA：左列=简约功能清单，右侧=所选功能的详情大面板（用户拍板 2026-11-30）
type FeatureId = 'courses' | 'countdown' | 'pomodoro' | 'weather' | 'plan' | 'alarm' | 'music' | 'route';

// 平板（安卓 UA）精简模式：音乐区/查地图仅桌面显示（用户拍板 2026-12-02）
const IS_PAD = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

const ALL_FEATURES: Array<{ id: FeatureId; label: string }> = [
  { id: 'weather', label: '🌤 天气' },
  { id: 'alarm', label: '⏰ 闹钟' },
  { id: 'countdown', label: '⏳ 倒计时' },
  { id: 'pomodoro', label: '🍅 番茄钟' },
  { id: 'courses', label: '📚 课程表' },
  { id: 'plan', label: '📝 待办项' },
  { id: 'music', label: '🎵 音乐区' },
  { id: 'route', label: '🗺 查地图' },
];
const PAD_HIDDEN: FeatureId[] = ['music', 'route'];
const FEATURE_LIST = ALL_FEATURES.filter(f => !(IS_PAD && PAD_HIDDEN.includes(f.id)));
const FEATURE_IDS: FeatureId[] = FEATURE_LIST.map(f => f.id);
const FEATURE_TABS = FEATURE_LIST;

const ACTIVE_FEATURE_KEY = 'jinger.activefeature';
const ALARMS_KEY = 'jinger.alarms';

// 闹钟由 App 统一管理：天气面板（到点播报）和闹钟面板共用同一份，并持久化
function loadAlarms(): WeatherAlarm[] {
  try {
    const raw = localStorage.getItem(ALARMS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is WeatherAlarm =>
            item && typeof item.hour === 'number' && typeof item.minute === 'number',
        );
      }
    }
  } catch {
    // 落到默认
  }
  return [{ id: '1', hour: 8, minute: 0, enabled: false, triggeredToday: false }];
}

// 皮肤已收敛为唯一「晨雾白」（见 index.css :root），不再提供主题切换
function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isTauriEnv] = useState(() => isTauri());
  const runtimeLabel = useMemo(() => {
    if (!isTauriEnv) {
      return 'Web 浏览器';
    }
    if (IS_PAD) {
      return 'Android 平板';
    }
    return /windows/i.test(navigator.userAgent) ? 'Windows 原生' : 'macOS 原生';
  }, [isTauriEnv]);
  const { settings, loaded, updateSetting, toggleSetting } = useSettings();

  const [activeFeature, setActiveFeature] = useState<FeatureId>(() => {
    const saved = localStorage.getItem(ACTIVE_FEATURE_KEY) as FeatureId | null;
    return saved && FEATURE_IDS.includes(saved) ? saved : 'weather';
  });
  const [weatherSummary, setWeatherSummary] = useState<WeatherSummary | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  // 周期课程（设置抽屉里管理每周固定课表）
  const [pcName, setPcName] = useState('');
  const [pcStart, setPcStart] = useState('17:00');
  const [pcEnd, setPcEnd] = useState('18:00');
  const [pcWeekday, setPcWeekday] = useState<number[]>([6]);
  const [pcErrors, setPcErrors] = useState<string[]>([]);
  // 右区可收合（用户拍板 2026-11-30）：默认收起，点开显示、再点收起。
  // 收起用 display:none 而非卸载——外链歌单/本地音乐继续播放不受影响。
  const [rightOpen, setRightOpen] = useState(() => localStorage.getItem('jinger.rightopen') === '1');

  const persistRightOpen = useCallback((v: boolean) => {
    try {
      localStorage.setItem('jinger.rightopen', v ? '1' : '0');
    } catch {
      // 存储不可用时仅本次会话生效
    }
  }, []);

  const toggleRightOpen = useCallback(() => {
    setRightOpen(prev => {
      persistRightOpen(!prev);
      return !prev;
    });
  }, [persistRightOpen]);

  // 点击左列功能项：选中并展开右侧详情（不再做点击收缩——用户拍板 2026-11-30）
  const openFeature = useCallback((id: FeatureId) => {
    setActiveFeature(id);
    setRightOpen(true);
    persistRightOpen(true);
    try {
      localStorage.setItem(ACTIVE_FEATURE_KEY, id);
    } catch {
      // 存储不可用时仅本次会话生效
    }
  }, [persistRightOpen]);

  const pomodoro = usePomodoro({
    soundEnabled: settings.soundEnabled,
    notificationsEnabled: settings.notifications,
    nickname: settings.nickname,
  });
  const plan = usePlan();
  // Jinger 待办提到 App 层：这样一启动就排好到点提醒，不依赖是否打开待办页
  const jingerTasks = useJingerTasks({ base: settings.jingerBase, apiKey: settings.jingerApiKey });
  useTaskAlarms(jingerTasks.tasks);
  const courses = useCourses();
  const countdown = useCountdown({
    nickname: settings.nickname,
    notificationsEnabled: settings.notifications,
    soundEnabled: settings.soundEnabled,
  });

  // 闹钟：App 级单一数据源（持久化；天气面板的到点检查与闹钟面板共享）
  const [alarms, setAlarms] = useState<WeatherAlarm[]>(() => loadAlarms());

  useEffect(() => {
    try {
      localStorage.setItem(ALARMS_KEY, JSON.stringify(alarms));
    } catch {
      // 存储不可用时仅本次会话生效
    }
  }, [alarms]);

  const addAlarm = useCallback((hour: number, minute: number) => {
    setAlarms(prev => [
      ...prev,
      { id: Date.now().toString(), hour, minute, enabled: true, triggeredToday: false },
    ]);
  }, []);

  const removeAlarm = useCallback((id: string) => {
    setAlarms(prev => prev.filter(alarm => alarm.id !== id));
  }, []);

  const toggleAlarm = useCallback((id: string) => {
    setAlarms(prev => prev.map(alarm =>
      alarm.id === id ? { ...alarm, enabled: !alarm.enabled } : alarm,
    ));
  }, []);

  // 把工作台状态每秒同步给桌面小组件（%APPDATA%\DidaWorkspace\workspace-state.json），
  // 让右下角组件能像主程序一样点清单切换面板、看到真实的倒计时/番茄钟/待办。
  const workspaceStateRef = useRef({ alarms, countdown, pomodoro, plan });
  useEffect(() => {
    workspaceStateRef.current = { alarms, countdown, pomodoro, plan };
  });

  useEffect(() => {
    if (!isTauriEnv) {
      return;
    }

    let lastSynced = '';
    let lastWriteAt = 0;
    const sync = () => {
      const current = workspaceStateRef.current;
      const body = JSON.stringify({
        alarms: current.alarms.map(a => ({ id: a.id, hour: a.hour, minute: a.minute, enabled: a.enabled })),
        countdown: {
          label: current.countdown.label,
          formatted: current.countdown.formattedTime,
          timeLeft: current.countdown.timeLeft,
          isRunning: current.countdown.isRunning,
          finished: current.countdown.finished,
        },
        pomodoro: {
          mode: current.pomodoro.mode,
          formatted: current.pomodoro.formattedTime,
          isRunning: current.pomodoro.isRunning,
          completedSessions: current.pomodoro.completedSessions,
        },
        plan: current.plan.plan.items.map(item => ({ id: item.id, text: item.text, done: item.done })),
      });

      // 内容没变也每 30 秒写一次心跳：桌面组件靠 updatedAt 判断主程序是否在跑
      const unchanged = body === lastSynced;
      if (unchanged && Date.now() - lastWriteAt < 30_000) {
        return;
      }
      lastSynced = body;
      lastWriteAt = Date.now();

      const payload = JSON.stringify({
        updatedAt: Date.now(),
        ...JSON.parse(body),
      });
      invoke('save_workspace_state', { json: payload }).catch(() => undefined);
    };

    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, [isTauriEnv]);

  // ── 桌面组件的反向命令通道 ──
  // 组件把命令追加进 %APPDATA%\DidaWorkspace\commands.jsonl，Rust 侧轮询消费并
  // 发 workspace://command 事件到这里；全部走既有的状态 setter，1 秒内状态回流组件。
  const {
    startWithDuration: countdownStart,
    pause: countdownPause,
    resume: countdownResume,
    cancel: countdownCancel,
    dismissFinished: countdownDismiss,
  } = countdown;
  const { start: pomodoroStart, pause: pomodoroPause, reset: pomodoroReset, skip: pomodoroSkip } = pomodoro;
  const { add: planAdd, toggle: planToggle, remove: planRemove } = plan;

  const applyWorkspaceCommand = useCallback((type: string, payload: Record<string, unknown>) => {
    const num = (key: string) => Number(payload[key]);
    const str = (key: string) => String(payload[key] ?? '');

    switch (type) {
      case 'alarm.add':
        addAlarm(num('hour'), num('minute'));
        break;
      case 'alarm.toggle':
        toggleAlarm(str('id'));
        break;
      case 'alarm.remove':
        removeAlarm(str('id'));
        break;
      case 'countdown.start':
        countdownStart(num('minutes'), str('label') || '下课');
        break;
      case 'countdown.pause':
        countdownPause();
        break;
      case 'countdown.resume':
        countdownResume();
        break;
      case 'countdown.cancel':
        countdownCancel();
        break;
      case 'countdown.dismiss':
        countdownDismiss();
        break;
      case 'pomodoro.start':
        pomodoroStart();
        break;
      case 'pomodoro.pause':
        pomodoroPause();
        break;
      case 'pomodoro.reset':
        pomodoroReset();
        break;
      case 'pomodoro.skip':
        pomodoroSkip();
        break;
      case 'plan.add':
        planAdd(str('text'));
        break;
      case 'plan.toggle':
        planToggle(str('id'));
        break;
      case 'plan.remove':
        planRemove(str('id'));
        break;
      default:
        console.warn('未知的桌面组件命令:', type);
        break;
    }
  }, [
    addAlarm,
    toggleAlarm,
    removeAlarm,
    countdownStart,
    countdownPause,
    countdownResume,
    countdownCancel,
    countdownDismiss,
    pomodoroStart,
    pomodoroPause,
    pomodoroReset,
    pomodoroSkip,
    planAdd,
    planToggle,
    planRemove,
  ]);

  useEffect(() => {
    if (!isTauriEnv) {
      return;
    }

    let unlisten: (() => void) | undefined;

    listen<string>('workspace://command', (event) => {
      try {
        const cmd = JSON.parse(event.payload) as { type: string; payload?: Record<string, unknown> };
        applyWorkspaceCommand(cmd.type, cmd.payload ?? {});
      } catch (error) {
        console.error('桌面组件命令解析失败:', error);
      }
    }).then((dispose) => {
      unlisten = dispose;
    });

    return () => {
      unlisten?.();
    };
  }, [isTauriEnv, applyWorkspaceCommand]);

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

  const periodicCourses = courses.courses.filter(c => !c.date);

  const addPeriodicCourse = useCallback(() => {
    const errs = courses.add({ name: pcName, weekday: pcWeekday, start: pcStart, end: pcEnd, place: '' });
    if (errs && errs.length > 0) {
      setPcErrors(errs);
      return;
    }
    setPcName('');
    setPcErrors([]);
  }, [courses, pcName, pcStart, pcEnd, pcWeekday]);

  // 左列清单实时摘要
  const nowTs = Date.now();
  const todaySorted = useMemo(
    () => sortToday(courses.courses.filter(c => matchToday(c, new Date(nowTs)))),
    [courses.courses, nowTs],
  );
  const nextCourse = todaySorted.find(c => courseEndTarget(c, nowTs) !== null);
  const courseSummary = todaySorted.length === 0
    ? '今天没有课'
    : nextCourse
      ? `${nextCourse.start} ${nextCourse.name}`
      : '今日课已结束';
  const countdownSummary = countdown.finished
    ? '时间到了！'
    : countdown.timeLeft > 0
      ? `${countdown.formattedTime}${countdown.isRunning ? '' : ' · 已暂停'}`
      : '未开始';
  const pomodoroSummary = `${pomodoro.formattedTime} · ${pomodoro.isRunning ? (pomodoro.mode === 'work' ? '专注中' : '休息中') : '待命'}`;
  const weatherRowSummary = weatherSummary
    ? `${weatherSummary.icon} ${weatherSummary.temperature}° ${weatherSummary.city}`
    : '定位中…';
  const planDone = plan.plan.items.filter(i => i.done).length;
  // 侧边栏摘要优先显示 Jinger 云端待办数（配了才显示），否则显示本机清单完成度
  const planSummary = jingerTasks.configured
    ? (jingerTasks.tasks.length > 0 ? `${jingerTasks.tasks.length} 条待做` : '无待办')
    : plan.plan.items.length > 0
      ? `${planDone}/${plan.plan.items.length} 完成`
      : undefined;

  if (!loaded) {
    return <div className="flex items-center justify-center h-full text-slate-400">加载中...</div>;
  }

  return (
    <div className="flex h-full w-full select-none gap-4 p-4">
      {/* 左列：功能清单（宽:右区 = 1:2，用户拍板 2026-11-30） */}
      <div className="flex h-full w-1/3 min-w-[360px] shrink-0 flex-col">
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
          <DigitalClock />

          <FeatureRow icon={<Cloud size={18} />} title="天气" summary={weatherRowSummary} active={activeFeature === 'weather'} onClick={() => openFeature('weather')} />
          <FeatureRow icon={<BellRing size={18} />} title="闹钟" active={activeFeature === 'alarm'} onClick={() => openFeature('alarm')} />
          <FeatureRow icon={<Hourglass size={18} />} title="倒计时" summary={countdownSummary} active={activeFeature === 'countdown'} onClick={() => openFeature('countdown')} />
          <FeatureRow icon={<Brain size={18} />} title="番茄钟" summary={pomodoroSummary} active={activeFeature === 'pomodoro'} onClick={() => openFeature('pomodoro')} />
          <FeatureRow icon={<CalendarDays size={18} />} title="课程表" summary={courseSummary} active={activeFeature === 'courses'} onClick={() => openFeature('courses')} />
          <FeatureRow icon={<ListTodo size={18} />} title="待办项" summary={planSummary} active={activeFeature === 'plan'} onClick={() => openFeature('plan')} />
          {!IS_PAD && <FeatureRow icon={<Disc3 size={18} />} title="音乐区" active={activeFeature === 'music'} onClick={() => openFeature('music')} />}
          {!IS_PAD && <FeatureRow icon={<Footprints size={18} />} title="查地图" active={activeFeature === 'route'} onClick={() => openFeature('route')} />}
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

      {/* 右区：功能详情面板——标签切换、八视图常驻（切走不停播、倒计时不丢状态）；可收合（display:none 保持播放不断） */}
      <div className={`${rightOpen ? 'flex' : 'hidden'} h-full min-w-0 flex-1 flex-col gap-3`}>
        <div className="flex gap-2 overflow-x-auto">
          {FEATURE_TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => openFeature(tab.id)}
              className={`shrink-0 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                activeFeature === tab.id
                  ? 'bg-tomato/20 text-tomato ring-1 ring-tomato/30'
                  : 'bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative min-h-0 flex-1">
          {FEATURE_IDS.map(id => (
            <div key={id} className={id === activeFeature ? 'absolute inset-0 flex' : 'hidden'}>
              {id === 'courses' && (
                <CoursesDetail
                  courses={courses.courses}
                  add={courses.add}
                  update={courses.update}
                  remove={courses.remove}
                  onStartCountdown={(label, targetTs) => countdown.startAt(label, targetTs)}
                />
              )}
              {id === 'countdown' && <CountdownDetail countdown={countdown} />}
              {id === 'pomodoro' && (
                <PomodoroDetail
                  mode={pomodoro.mode}
                  formattedTime={pomodoro.formattedTime}
                  isRunning={pomodoro.isRunning}
                  progress={pomodoro.progress}
                  start={pomodoro.start}
                  pause={pomodoro.pause}
                  reset={pomodoro.reset}
                  skip={pomodoro.skip}
                  completedSessions={pomodoro.completedSessions}
                />
              )}
              {id === 'weather' && (
                <WeatherDetail
                  nickname={settings.nickname}
                  notificationsEnabled={settings.notifications}
                  soundEnabled={settings.soundEnabled}
                  amapKey={settings.amapKey}
                  amapSecurityCode={settings.amapSecurityCode}
                  alarms={alarms}
                  setAlarms={setAlarms}
                  onSummaryChange={setWeatherSummary}
                />
              )}
              {id === 'plan' && (
                <PlanDetail
                  plan={plan.plan}
                  selectedTaskId={selectedTaskId}
                  onSelectTask={setSelectedTaskId}
                  onAdd={plan.add}
                  onToggle={plan.toggle}
                  onRemove={plan.remove}
                  jinger={jingerTasks}
                />
              )}
              {id === 'alarm' && (
                <AlarmDetail
                  alarms={alarms}
                  addAlarm={addAlarm}
                  removeAlarm={removeAlarm}
                  toggleAlarm={toggleAlarm}
                />
              )}
              {id === 'music' && <MusicPane />}
              {id === 'route' && <RoutePane />}
            </div>
          ))}
        </div>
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
                    <p className="text-xs text-slate-500">到点弹系统横幅{IS_PAD ? '（看视频时也能收到）' : ''}和语音</p>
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

              {/* 高德 Key：定位识别城市名（支持 Web端 JS API 与 Web服务 Key） */}
              <div className="space-y-2">
                <label className="text-sm text-slate-300">
                  高德 Key（定位城市名{IS_PAD ? '' : ' · 步行路线'}）
                </label>
                <input
                  type="text"
                  value={settings.amapKey}
                  onChange={e => updateSetting('amapKey', e.target.value.trim())}
                  placeholder="高德 Key（Web端 JS API 或 Web服务）"
                  className="w-full px-3 py-2 bg-white/10 rounded-lg text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
                />
                <input
                  type="text"
                  value={settings.amapSecurityCode}
                  onChange={e => updateSetting('amapSecurityCode', e.target.value.trim())}
                  placeholder="安全密钥 securityJsCode（Web端 JS API 需填写）"
                  className="w-full px-3 py-2 bg-white/10 rounded-lg text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
                />
                <p className="text-xs text-slate-500">
                  lbs.amap.com → 控制台 → 应用管理 → 创建应用 → 添加 Key（选 Web端 JS API 需填安全密钥，选 Web服务仅填 Key）。填好后定位自动识别当前城市名。
                </p>
              </div>

              {/* Jinger 云端：待办项从这里读，点完成写回去 */}
              <div className="space-y-2">
                <label className="text-sm text-slate-300">Jinger 连接（待办项）</label>
                <input
                  type="text"
                  value={settings.jingerBase}
                  onChange={e => updateSetting('jingerBase', e.target.value.trim())}
                  placeholder="https://111.229.209.247:8005"
                  className="w-full px-3 py-2 bg-white/10 rounded-lg text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
                />
                <input
                  type="text"
                  value={settings.jingerApiKey}
                  onChange={e => updateSetting('jingerApiKey', e.target.value.trim())}
                  placeholder="访问凭证（jinger_sk_… 开头）"
                  className="w-full px-3 py-2 bg-white/10 rounded-lg text-sm font-mono placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
                />
                <p className="text-xs text-slate-500">
                  在 Jinger 网页版的「用户管理 → 平板 / 客户端凭证」里生成一把凭证填到这里。填好后「待办项 → 来自
                  Jinger」会显示云端全部待办，点圈即完成并回写。
                </p>
              </div>

              {/* 周期课程（每周固定课表） */}
              <div className="space-y-2">
                <label className="text-sm text-slate-300">周期课程（每周固定课表）</label>
                {periodicCourses.length > 0 && (
                  <div className="space-y-1">
                    {periodicCourses.map(c => (
                      <div key={c.id} className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2">
                        <span className="min-w-0 flex-1 truncate text-sm">{c.name}</span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-400">{c.start}-{c.end}</span>
                        <button
                          onClick={() => courses.remove(c.id)}
                          className="shrink-0 rounded p-1 text-slate-400 hover:text-red-400"
                          title="删除"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={pcName}
                    onChange={e => setPcName(e.target.value)}
                    placeholder="课名"
                    maxLength={20}
                    className="min-w-0 flex-1 rounded-lg bg-white/10 px-2 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
                  />
                  <input
                    type="time"
                    value={pcStart}
                    onChange={e => setPcStart(e.target.value)}
                    className="w-[86px] shrink-0 rounded-lg bg-white/10 px-1 py-2 text-xs tabular-nums focus:outline-none"
                  />
                  <input
                    type="time"
                    value={pcEnd}
                    onChange={e => setPcEnd(e.target.value)}
                    className="w-[86px] shrink-0 rounded-lg bg-white/10 px-1 py-2 text-xs tabular-nums focus:outline-none"
                  />
                </div>
                <div className="flex gap-1">
                  {['日', '一', '二', '三', '四', '五', '六'].map((label, wd) => (
                    <button
                      key={wd}
                      onClick={() => setPcWeekday(prev => prev.includes(wd) ? prev.filter(w => w !== wd) : [...prev, wd])}
                      className={`flex-1 rounded-lg py-1.5 text-xs transition-colors ${
                        pcWeekday.includes(wd) ? 'bg-tomato/25 text-tomato' : 'bg-white/10 text-slate-400 hover:bg-white/20'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {pcErrors.length > 0 && (
                  <p className="text-[11px] text-tomato">
                    {pcErrors.map(code => code === 'name' ? '请填写课名' : code === 'endBeforeStart' ? '结束需晚于开始' : code).join('；')}
                  </p>
                )}
                <button
                  onClick={addPeriodicCourse}
                  disabled={!pcName.trim()}
                  className="w-full rounded-lg bg-white/10 py-2 text-sm text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-40"
                >
                  添加周期课程
                </button>
              </div>
              {/* 关于 */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>版本</span>
                  <span>滴答滴 v3.0.0</span>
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
