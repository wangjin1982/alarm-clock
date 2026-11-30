import type { ReactNode } from 'react';

// 左列"简约功能清单"行：图标 + 名称 + 实时摘要；点击在右侧大面板展开详情。

interface FeatureRowProps {
  icon: ReactNode;
  title: string;
  /** 行内实时摘要（如"10:00 钢琴课"/"23:58 · 下课"） */
  summary?: ReactNode;
  active: boolean;
  onClick: () => void;
}

export function FeatureRow({ icon, title, summary, active, onClick }: FeatureRowProps) {
  return (
    <button
      onClick={onClick}
      className={`glass-panel flex w-full items-center gap-3 px-4 py-3 text-left text-slate-200 transition-all ${
        active ? 'ring-1 ring-tomato/40' : 'hover:bg-white/5'
      }`}
    >
      <span className="text-tomato">{icon}</span>
      <span className="shrink-0 text-sm font-medium">{title}</span>
      {summary != null && (
        <span className="ml-auto flex min-w-0 items-center gap-1 text-xs text-slate-400">
          {summary}
        </span>
      )}
    </button>
  );
}
