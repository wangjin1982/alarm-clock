import { useState } from 'react';
import { CheckCircle2, Circle, ListTodo, Play, Plus, Trash2 } from 'lucide-react';
import type { Plan } from '../../utils/plan';

// 本次计划详情（右侧大面板）：这两小时要做什么 + 番茄挂靠统计。状态在 App（usePlan）。

interface PlanDetailProps {
  plan: Plan;
  selectedTaskId: string | null;
  onSelectTask: (id: string | null) => void;
  onAdd: (text: string) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}

export function PlanDetail({
  plan,
  selectedTaskId,
  onSelectTask,
  onAdd,
  onToggle: toggleItem,
  onRemove,
}: PlanDetailProps) {
  const [text, setText] = useState('');

  const submit = () => {
    if (!text.trim()) {
      return;
    }
    onAdd(text);
    setText('');
  };

  const doneCount = plan.items.filter(item => item.done).length;
  const totalMin = plan.items.reduce((sum, item) => sum + item.focusMin, 0);
  const fmtMin = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 || ''}` : `${min}min`);

  return (
    <div className="glass-panel flex min-w-0 flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-slate-200">
          <ListTodo size={20} className="text-tomato" />
          <span className="font-medium">本次计划</span>
          <span className="text-xs text-slate-500">
            {plan.items.length === 0
              ? '这两小时要做什么？'
              : `${doneCount}/${plan.items.length} 完成 · 累计专注 ${fmtMin(totalMin)}`}
          </span>
        </div>
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {plan.items.length === 0 && (
          <p className="rounded-2xl bg-white/5 px-4 py-5 text-sm leading-relaxed text-slate-500">
            出门前写下这两小时要做的 ≤3 件事（如"改简历 / 写周报 / 回邮件"），
            完成打勾；点 ▶ 把专注番茄挂到某件事上，看每件事实际花了多少分钟。
            <br />明天自动清空——它是"这两小时"的清单，不是长期待办。
          </p>
        )}
        {plan.items.map(item => (
          <div
            key={item.id}
            className={`flex items-center gap-3 rounded-xl px-4 py-3 transition-colors ${
              selectedTaskId === item.id ? 'bg-tomato/10 ring-1 ring-tomato/30' : 'bg-white/5'
            }`}
          >
            <button onClick={() => toggleItem(item.id)} className="shrink-0" title={item.done ? '标记未完成' : '标记完成'}>
              {item.done
                ? <CheckCircle2 size={18} className="text-tomato" />
                : <Circle size={18} className="text-slate-400" />}
            </button>
            <span className={`min-w-0 flex-1 truncate text-base ${item.done ? 'text-slate-400 line-through' : ''}`}>
              {item.text}
            </span>
            {item.focusMin > 0 && (
              <span className="shrink-0 rounded bg-tomato/15 px-2 py-0.5 text-xs tabular-nums text-tomato">
                专注 {fmtMin(item.focusMin)}
              </span>
            )}
            <button
              onClick={() => onSelectTask(selectedTaskId === item.id ? null : item.id)}
              className={`shrink-0 rounded-lg p-2 transition-colors ${
                selectedTaskId === item.id
                  ? 'bg-tomato/20 text-tomato'
                  : 'text-slate-400 hover:bg-white/10'
              }`}
              title={selectedTaskId === item.id ? '取消挂靠番茄' : '专注时挂靠此任务'}
            >
              <Play size={13} />
            </button>
            <button
              onClick={() => onRemove(item.id)}
              className="shrink-0 rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10"
              title="删除"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}

        {plan.items.length >= 3 && (
          <p className="text-xs text-slate-500">
            两小时装不下太多——超过 3 件事容易啥都做不完。
          </p>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
        <input
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="添加一件事，回车确认"
          maxLength={30}
          className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2.5 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
        />
        <button
          onClick={submit}
          disabled={!text.trim()}
          className="shrink-0 rounded-lg bg-white/10 p-2.5 text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-40"
          title="添加"
        >
          <Plus size={15} />
        </button>
      </div>
      {selectedTaskId && (
        <p className="mt-2 text-xs text-tomato">
          番茄已挂靠该任务：每完成一个 25 分钟专注，自动累计到它名下。
        </p>
      )}
    </div>
  );
}
