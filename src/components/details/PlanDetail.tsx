import { useState } from 'react';
import { CheckCircle2, Circle, ListTodo, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { Plan } from '../../utils/plan';
import type { UseJingerTasks } from '../../hooks/useJingerTasks';

// 本次计划详情（右侧大面板）：这两小时要做什么 + 番茄挂靠统计。状态在 App（usePlan）。
// 另有一组「来自 Jinger」的待办：数据在 Jinger 云端,这里只读 + 点完成,不存本地副本。
// Jinger 数据由 App 统一持有（那边同时负责排到点闹钟）。

interface PlanDetailProps {
  plan: Plan;
  selectedTaskId: string | null;
  onSelectTask: (id: string | null) => void;
  onAdd: (text: string) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  /** Jinger 待办状态（含配置是否完整、刷新、完成） */
  jinger: UseJingerTasks;
}

const SOURCE_LABELS: Record<string, string> = {
  call_plan: 'Call Plan',
  review: '复盘',
  manual: '手动',
  note: '随手记',
};

/** 「2026-12-20」→「12-20」;今天/明天给口语标签。 */
function dueLabel(due: string | null): string | null {
  if (!due) return null;
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (due === key) return '今天';
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const tKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  if (due === tKey) return '明天';
  return due.slice(5); // MM-DD
}

function taskBadge(due: string | null): { text: string; cls: string } | null {
  const label = dueLabel(due);
  if (!label) return null;
  const overdue = label !== '今天' && label !== '明天' && due !== null && due < new Date().toISOString().slice(0, 10);
  return { text: overdue ? `逾期 ${label}` : label, cls: overdue ? 'bg-red-500/20 text-red-300' : 'bg-white/10 text-slate-300' };
}

export function PlanDetail({
  plan,
  selectedTaskId,
  onSelectTask,
  onAdd,
  onToggle: toggleItem,
  onRemove,
  jinger,
}: PlanDetailProps) {
  const [text, setText] = useState('');
  // 有配 Jinger 就默认看云端待办;没配就看本机清单
  const [view, setView] = useState<'jinger' | 'local'>(jinger.configured ? 'jinger' : 'local');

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
          <span className="font-medium">待办项</span>
          <span className="text-xs text-slate-500">
            {view === 'jinger'
              ? jinger.configured
                ? `${jinger.tasks.length} 条待做`
                : '未配置'
              : plan.items.length === 0
                ? ''
                : `${doneCount}/${plan.items.length} 完成 · 专注 ${fmtMin(totalMin)}`}
          </span>
        </div>
        <div className="flex shrink-0 rounded-lg bg-white/5 p-0.5 text-xs">
          <button
            onClick={() => setView('jinger')}
            className={`rounded-md px-2.5 py-1 transition-colors ${view === 'jinger' ? 'bg-tomato/20 text-tomato' : 'text-slate-400'}`}
          >
            来自 Jinger
          </button>
          <button
            onClick={() => setView('local')}
            className={`rounded-md px-2.5 py-1 transition-colors ${view === 'local' ? 'bg-tomato/20 text-tomato' : 'text-slate-400'}`}
          >
            本机清单
          </button>
        </div>
      </div>

      {view === 'jinger' ? (
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          {!jinger.configured ? (
            <div className="rounded-2xl bg-white/5 px-4 py-5 text-sm leading-relaxed text-slate-400">
              还没连 Jinger。
              <br />
              到「设置」里填 Jinger 地址和访问凭证（在 Jinger 的「用户管理」页生成），
              这里就会显示你在 Jinger 里的全部待办。
            </div>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {jinger.loading
                    ? '同步中…'
                    : jinger.lastSync
                      ? `同步于 ${new Date(jinger.lastSync).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
                      : ''}
                </span>
                <button
                  onClick={() => void jinger.refresh()}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-slate-400 transition-colors hover:bg-white/10"
                  title="刷新"
                >
                  <RefreshCw size={12} className={jinger.loading ? 'animate-spin' : ''} />
                  刷新
                </button>
              </div>
              {jinger.error && (
                <p className="mb-2 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{jinger.error}</p>
              )}
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {jinger.tasks.length === 0 && !jinger.loading && !jinger.error && (
                  <p className="rounded-2xl bg-white/5 px-4 py-5 text-sm text-slate-500">
                    Jinger 里没有未完成的待办。
                  </p>
                )}
                {jinger.tasks.map(task => {
                  const badge = taskBadge(task.due_date);
                  const busy = jinger.completing === task.task_id;
                  return (
                    <div key={task.task_id} className="flex items-start gap-3 rounded-xl bg-white/5 px-4 py-3">
                      <button
                        onClick={() => void jinger.complete(task.task_id)}
                        disabled={busy}
                        className="mt-0.5 shrink-0 disabled:opacity-40"
                        title="标记完成"
                      >
                        <Circle size={18} className="text-slate-400" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug text-slate-200">{task.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-slate-400">
                            {SOURCE_LABELS[task.source] ?? task.source}
                          </span>
                          {badge && <span className={`rounded px-1.5 py-0.5 ${badge.cls}`}>{badge.text}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {plan.items.length === 0 && (
              <p className="rounded-2xl bg-white/5 px-4 py-5 text-sm text-slate-500">暂无待办</p>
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
                已超过 3 件
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
            <input
              type="text"
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && submit()}
              placeholder="添加待办"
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
        </>
      )}
    </div>
  );
}
