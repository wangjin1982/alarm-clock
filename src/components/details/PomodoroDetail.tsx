import { Play, Pause, RotateCcw, SkipForward, Coffee, Brain } from 'lucide-react';
import type { PomodoroMode } from '../../hooks/usePomodoro';

// 番茄钟详情（右侧大面板）：大计时器 + 进度 + 控制。状态在 App（usePomodoro）。

interface PomodoroDetailProps {
  mode: PomodoroMode;
  formattedTime: string;
  isRunning: boolean;
  progress: number;
  start: () => void;
  pause: () => void;
  reset: () => void;
  skip: () => void;
  /** 今日完成数（左列摘要也用） */
  completedSessions: number;
}

const modeConfig: Record<PomodoroMode, { icon: React.ReactNode; label: string; color: string; bgColor: string; gradient: string }> = {
  work: {
    icon: <Brain size={18} />,
    label: '专注中',
    color: 'text-tomato',
    bgColor: 'bg-tomato',
    gradient: 'from-rose-400 via-tomato to-orange-500',
  },
  break: {
    icon: <Coffee size={18} />,
    label: '休息中',
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-400',
    gradient: 'from-emerald-400 via-teal-400 to-cyan-400',
  },
  idle: {
    icon: <Brain size={18} />,
    label: '准备专注',
    color: 'text-slate-400',
    bgColor: 'bg-slate-400',
    gradient: 'from-slate-400 via-slate-500 to-slate-400',
  },
};

export function PomodoroDetail({
  mode,
  formattedTime,
  isRunning,
  progress,
  start,
  pause,
  reset,
  skip,
  completedSessions,
}: PomodoroDetailProps) {
  const config = modeConfig[mode];

  return (
    <div className="glass-panel flex min-w-0 flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-slate-200">
          {config.icon}
          <span className="font-medium">番茄钟</span>
          <span className="text-xs text-slate-500">
            今日 {completedSessions} 个 · {formattedTime}
          </span>
        </div>
        <span className={`flex items-center gap-1.5 text-xs font-medium ${config.color}`}>
          {isRunning && (
            <span className="relative flex h-1.5 w-1.5">
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${config.bgColor} opacity-75`} />
              <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${config.bgColor}`} />
            </span>
          )}
          {config.label}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center py-6">
        <div className={`text-center text-8xl font-bold leading-none tracking-[-0.08em] tabular-nums ${config.color}`}>
          {formattedTime}
        </div>

        <div className="mx-auto mt-8 w-full max-w-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-[0.22em] text-slate-500">Progress</span>
            {isRunning && <span className={`text-xs ${config.color}`}>运行中</span>}
          </div>
          <div className="h-3 bg-white/10 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${config.gradient} transition-all duration-1000 ease-linear`}
              style={{ width: `${progress}%` }}
            >
              <div className="relative h-full w-full overflow-hidden">
                <div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  style={{ animation: isRunning ? 'shimmer 2s infinite' : 'none' }}
                />
              </div>
            </div>
          </div>
          <div className="mt-1 flex justify-between">
            {[0, 25, 50, 75, 100].map(mark => (
              <div key={mark} className="flex flex-col items-center">
                <div className={`mt-0.5 h-1 w-0.5 ${progress >= mark ? config.bgColor : 'bg-white/20'}`} />
                <span className="mt-0.5 text-[8px] text-slate-500">{mark}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          onClick={reset}
          className="flex-1 rounded-lg bg-white/10 py-2.5 text-slate-300 text-sm font-medium transition-all hover:bg-white/20 active:scale-95"
          title="重置"
        >
          <RotateCcw size={16} className="mx-auto" />
        </button>
        {isRunning ? (
          <button
            onClick={pause}
            className={`flex-[2] rounded-lg bg-gradient-to-r ${config.gradient} py-2.5 text-white shadow-lg transition-all hover:opacity-90 active:scale-95 text-sm font-medium flex items-center justify-center gap-2`}
          >
            <Pause size={18} fill="currentColor" />
            <span>暂停</span>
          </button>
        ) : (
          <button
            onClick={start}
            className={`flex-[2] rounded-lg bg-gradient-to-r ${config.gradient} py-2.5 text-white shadow-lg transition-all hover:opacity-90 active:scale-95 text-sm font-medium flex items-center justify-center gap-2`}
          >
            <Play size={18} fill="currentColor" />
            <span>{mode === 'idle' ? '开始专注' : '继续'}</span>
          </button>
        )}
        <button
          onClick={skip}
          className="flex-1 rounded-lg bg-white/10 py-2.5 text-slate-300 text-sm font-medium transition-all hover:bg-white/20 active:scale-95"
          title="跳过"
        >
          <SkipForward size={16} className="mx-auto" />
        </button>
      </div>

      <div className="mt-3 text-center text-xs text-slate-500">
        {mode === 'work' ? '25分钟专注工作，保持高效' : mode === 'break' ? '5分钟休息，放松身心' : '点「开始专注」；可在「本次计划」里挂靠任务统计专注分钟'}
      </div>

      <style>{`
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
