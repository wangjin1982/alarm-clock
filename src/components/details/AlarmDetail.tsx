import { useState } from 'react';
import { BellRing, Clock3, Plus, Trash2 } from 'lucide-react';
import { useWeather } from '../../hooks/useWeather';

// 闹钟详情（右侧大面板）：定时提醒列表 + 行内添加。闹钟状态自包含（useWeather 的闹钟切片）。

interface AlarmDetailProps {
  nickname: string;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
}

export function AlarmDetail({ nickname, notificationsEnabled, soundEnabled }: AlarmDetailProps) {
  const { alarms, addAlarm, removeAlarm, toggleAlarm } = useWeather({
    nickname,
    notificationsEnabled,
    soundEnabled,
  });

  const [newHour, setNewHour] = useState(8);
  const [newMinute, setNewMinute] = useState(0);
  const enabledCount = alarms.filter(alarm => alarm.enabled).length;

  return (
    <div className="glass-panel flex min-w-0 flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-slate-200">
          <BellRing size={20} className="text-sky-light" />
          <span className="font-medium">闹钟</span>
          <span className="text-xs text-slate-500">{enabledCount} 个已开启 · 到点自动提醒</span>
        </div>
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {alarms.length === 0 && (
          <p className="rounded-2xl bg-white/5 px-4 py-5 text-sm text-slate-500">
            还没有闹钟。适合固定时刻的提醒（如"每天 7:50 出门"）；临时的倒计时请用「倒计时」。
          </p>
        )}
        {alarms.map(alarm => (
          <div
            key={alarm.id}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 transition-all ${
              alarm.enabled
                ? 'border-sky-500/20 bg-sky-500/10'
                : 'border-transparent bg-white/5'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className={`rounded-lg px-3 py-2 font-mono text-xl tracking-tight ${
                alarm.enabled ? 'bg-sky-500/15 text-sky-300' : 'bg-white/5 text-slate-500'
              }`}>
                {alarm.hour.toString().padStart(2, '0')}:{alarm.minute.toString().padStart(2, '0')}
              </div>
              <div>
                <div className="text-sm text-slate-200">
                  {alarm.enabled ? '闹钟已开启' : '闹钟已暂停'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">到点后自动提醒</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => toggleAlarm(alarm.id)}
                className={`relative h-5 w-10 rounded-full transition-colors ${
                  alarm.enabled ? 'bg-sky-500' : 'bg-slate-600'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                    alarm.enabled ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
              <button
                onClick={() => removeAlarm(alarm.id)}
                className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
                title="删除闹钟"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 行内添加 */}
      <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
        <Clock3 size={14} className="shrink-0 text-slate-500" />
        <select
          value={newHour}
          onChange={e => setNewHour(Number(e.target.value))}
          className="rounded-lg bg-white/10 px-2 py-2 text-center text-sm"
        >
          {Array.from({ length: 24 }, (_, index) => (
            <option key={index} value={index}>{index.toString().padStart(2, '0')}</option>
          ))}
        </select>
        <span className="text-lg">:</span>
        <select
          value={newMinute}
          onChange={e => setNewMinute(Number(e.target.value))}
          className="rounded-lg bg-white/10 px-2 py-2 text-center text-sm"
        >
          {[0, 5, 10, 15, 20, 30, 45].map(minute => (
            <option key={minute} value={minute}>{minute.toString().padStart(2, '0')}</option>
          ))}
        </select>
        <button
          onClick={() => addAlarm(newHour, newMinute)}
          className="ml-auto flex items-center gap-1 rounded-lg bg-sky-500 px-4 py-2 text-sm text-white transition-colors hover:bg-sky-600"
        >
          <Plus size={14} />
          添加闹钟
        </button>
      </div>
    </div>
  );
}
