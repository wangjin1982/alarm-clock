import { useState } from 'react';
import { CheckCircle2, Circle, ListTodo, Play, Plus, Trash2 } from 'lucide-react';
import type { Plan } from '../utils/plan';
import { SectionCard } from './SectionCard';

interface PlanWidgetProps {
  plan: Plan;
  /** 番茄挂靠的任务 id（null = 未挂靠） */
  selectedTaskId: string | null;
  onSelectTask: (id: string | null) => void;
  onAdd: (text: string) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  expanded: boolean;
  onToggleCard: () => void;
}

export function PlanWidget({
  plan,
  selectedTaskId,
  onSelectTask,
  onAdd,
  onToggle: toggleItem,
  onRemove,
  expanded,
  onToggleCard,
}: PlanWidgetProps) {
  const [text, setText] = useState('');

  const submit = () => {
    if (!text.trim()) {
      return;
    }
    onAdd(text);
    setText('');
  };

  const doneCount = plan.items.filter(item => item.done).length;
  const summary = plan.items.length === 0
    ? '这两小时要做什么？'
    : `${doneCount}/${plan.items.length} 完成`;

  const fmtMin = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 || ''}` : `${min}min`);

  return (
    <SectionCard
      icon={<ListTodo size={18} />}
      iconColor="text-tomato"
      title="本次计划"
      expanded={expanded}
      onToggle={onToggleCard}
      summary={<span className="truncate">{summary}</span>}
    >
      <div className="space-y-1.5">
        {plan.items.length === 0 && (
          <p className="rounded-xl bg-white/5 px-3 py-2 text-xs text-slate-500">
            写下这两小时要做的 ≤3 件事，明天自动清空。
          </p>
        )}
        {plan.items.map(item => (
          <div
            key={item.id}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 transition-colors ${
              selectedTaskId === item.id ? 'bg-tomato/10 ring-1 ring-tomato/30' : 'bg-white/5'
            }`}
          >
            <button onClick={() => toggleItem(item.id)} className="shrink-0" title={item.done ? '标记未完成' : '标记完成'}>
              {item.done
                ? <CheckCircle2 size={16} className="text-tomato" />
                : <Circle size={16} className="text-slate-400" />}
            </button>
            <span className={`min-w-0 flex-1 truncate text-sm ${item.done ? 'text-slate-400 line-through' : ''}`}>
              {item.text}
            </span>
            {item.focusMin > 0 && (
              <span className="shrink-0 rounded bg-tomato/15 px-1.5 py-0.5 text-[10px] tabular-nums text-tomato">
                专注 {fmtMin(item.focusMin)}
              </span>
            )}
            <button
              onClick={() => onSelectTask(selectedTaskId === item.id ? null : item.id)}
              className={`shrink-0 rounded-lg p-1.5 transition-colors ${
                selectedTaskId === item.id
                  ? 'bg-tomato/20 text-tomato'
                  : 'text-slate-400 hover:bg-white/10'
              }`}
              title={selectedTaskId === item.id ? '取消挂靠番茄' : '专注时挂靠此任务'}
            >
              <Play size={12} />
            </button>
            <button
              onClick={() => onRemove(item.id)}
              className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10"
              title="删除"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      {plan.items.length >= 3 && (
        <p className="mt-1.5 text-[11px] text-slate-500">
          两小时装不下太多——超过 3 件事容易啥都做不完。
        </p>
      )}

      <div className="mt-2 flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="添加一件事，回车确认"
          maxLength={30}
          className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
        />
        <button
          onClick={submit}
          disabled={!text.trim()}
          className="shrink-0 rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-40"
          title="添加"
        >
          <Plus size={14} />
        </button>
      </div>
      {selectedTaskId && (
        <p className="mt-1.5 text-[11px] text-tomato">
          番茄已挂靠该任务：每完成一个 25 分钟专注，自动累计到它名下。
        </p>
      )}
    </SectionCard>
  );
}
