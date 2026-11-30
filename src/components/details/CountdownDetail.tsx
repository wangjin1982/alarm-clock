import { useState } from 'react';
import { Hourglass, PartyPopper, Pause, Play, Plus, X } from 'lucide-react';
import { formatClockShort } from '../../utils/countdown';
import type { useCountdown } from '../../hooks/useCountdown';

// 倒计时详情（右侧大面板）：自由设定（时刻/时长）+ 运行态控制。
// useCountdown 状态在 App；本组件纯展示。

interface CountdownDetailProps {
  countdown: ReturnType<typeof useCountdown>;
}

const PRESET_MINUTES = [15, 30, 45, 60];
const AMBER = 'text-amber-300';
const AMBER_GRADIENT = 'from-amber-400 via-orange-400 to-amber-500';

function TimeSelect({
  value,
  options,
  onChange,
}: {
  value: number;
  options: number[];
  onChange: (value: number) => void;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className="rounded-lg bg-white/10 px-3 py-2 text-center"
    >
      {options.map(option => (
        <option key={option} value={option}>
          {option.toString().padStart(2, '0')}
        </option>
      ))}
    </select>
  );
}

export function CountdownDetail({ countdown }: CountdownDetailProps) {
  const now = new Date();
  const [targetHour, setTargetHour] = useState(Math.min(23, now.getHours() + 1));
  const [targetMinute, setTargetMinute] = useState(0);

  const targetTimestamp = countdown.isRunning && countdown.endsAt ? countdown.endsAt : null;

  return (
    <div className="glass-panel flex min-w-0 flex-1 flex-col p-5">
      <div className="flex items-center gap-2 text-slate-200">
        <Hourglass size={20} className={AMBER} />
        <span className="font-medium">倒计时</span>
        <span className="text-xs text-slate-500">
          {countdown.finished
            ? `${countdown.label}时间到了`
            : countdown.timeLeft > 0
              ? '进行中，到点自动提醒'
              : '设个时刻或时长，到点提醒'}
        </span>
      </div>

      <div className="mt-6 flex min-h-0 flex-1 flex-col justify-center">
        {countdown.finished ? (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-4 py-8">
            <div className={`flex items-center gap-2 text-base font-medium ${AMBER}`}>
              <PartyPopper size={18} />
              <span>{countdown.label}时间到了</span>
            </div>
            <p className="text-xs text-slate-400">正在循环提醒，点下方按钮停止</p>
            <button
              onClick={countdown.dismissFinished}
              className="rounded-lg bg-amber-400/20 px-6 py-2 text-sm text-amber-200 transition-colors hover:bg-amber-400/30"
            >
              知道了（停止响铃）
            </button>
          </div>
        ) : countdown.timeLeft > 0 ? (
          <div className="mx-auto w-full max-w-md space-y-4">
            <div className="flex items-end justify-between">
              <div className="text-sm text-slate-400">
                距离{countdown.label}
                {targetTimestamp && (
                  <span className="text-slate-500"> · 预计 {formatClockShort(targetTimestamp)}</span>
                )}
              </div>
              <div className={`text-6xl font-bold leading-none tracking-[-0.06em] tabular-nums ${AMBER}`}>
                {countdown.formattedTime}
              </div>
            </div>

            <div className="h-2.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${AMBER_GRADIENT} transition-all duration-1000 ease-linear`}
                style={{ width: `${countdown.progress}%` }}
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => countdown.extendMinutes(5)}
                className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-white/10 py-2.5 text-slate-300 text-sm transition-all hover:bg-white/20 active:scale-95"
                title="延长 5 分钟（孩子拖堂）"
              >
                <Plus size={15} />
                <span>5分钟</span>
              </button>
              {countdown.isRunning ? (
                <button
                  onClick={countdown.pause}
                  className={`flex-[2] flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r ${AMBER_GRADIENT} py-2.5 text-white text-sm font-medium shadow-lg transition-all hover:opacity-90 active:scale-95`}
                >
                  <Pause size={17} fill="currentColor" />
                  <span>暂停</span>
                </button>
              ) : (
                <button
                  onClick={countdown.resume}
                  className={`flex-[2] flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r ${AMBER_GRADIENT} py-2.5 text-white text-sm font-medium shadow-lg transition-all hover:opacity-90 active:scale-95`}
                >
                  <Play size={17} fill="currentColor" />
                  <span>继续</span>
                </button>
              )}
              <button
                onClick={countdown.cancel}
                className="rounded-lg bg-white/10 p-2.5 text-slate-300 transition-all hover:bg-white/20 active:scale-95"
                title="取消倒计时"
              >
                <X size={17} />
              </button>
            </div>
            <p className="text-center text-[11px] text-slate-500">
              切到别的标签页也没关系——页面标题一直显示剩余时间。
            </p>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-md space-y-4">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={countdown.label}
                onChange={(event) => countdown.setLabel(event.target.value)}
                maxLength={10}
                placeholder="下课"
                className="w-28 rounded-lg bg-white/10 px-3 py-2.5 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              />
              <span className="text-xs text-slate-500">事项名称，例如：下课 / 接孩子</span>
            </div>

            <div className="flex items-center gap-2">
              <TimeSelect
                value={targetHour}
                options={Array.from({ length: 24 }, (_, index) => index)}
                onChange={setTargetHour}
              />
              <span className="text-lg">:</span>
              <TimeSelect
                value={targetMinute}
                options={[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]}
                onChange={setTargetMinute}
              />
              <button
                onClick={() => countdown.startWithTargetTime(targetHour, targetMinute, countdown.label)}
                className={`flex-1 rounded-lg bg-gradient-to-r ${AMBER_GRADIENT} py-2.5 text-sm font-medium text-white shadow-lg transition-all hover:opacity-90 active:scale-95`}
              >
                到点开始
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              {PRESET_MINUTES.map(minutes => (
                <button
                  key={minutes}
                  onClick={() => countdown.startWithDuration(minutes, countdown.label)}
                  className="flex-1 rounded-lg bg-white/10 py-2 text-xs text-slate-300 transition-colors hover:bg-white/20"
                >
                  {minutes}分钟
                </button>
              ))}
            </div>

            <p className="text-center text-[11px] text-slate-500">
              课程卡上的「⏱ 下课倒计时」会直接帮你起表，不用手设时间。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
