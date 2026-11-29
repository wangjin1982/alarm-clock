// 「本次两小时计划」（FR-8）纯逻辑：按日作用域、软限制、番茄挂靠统计。
// vitest 覆盖（plan.test.ts）。

export interface PlanItem {
  id: string;
  text: string;
  done: boolean;
  /** 番茄挂靠累计的专注分钟 */
  focusMin: number;
}

export interface Plan {
  date: string; // "YYYY-MM-DD"
  items: PlanItem[];
}

export function newPlan(date: string): Plan {
  return { date, items: [] };
}

/** 跨日清空：昨天的计划今天打开即新空计划（E-FR8-1） */
export function rollOver(plan: Plan, todayKey: string): Plan {
  return plan.date === todayKey ? plan : newPlan(todayKey);
}

function nextId(items: PlanItem[]): string {
  return `p${Date.now().toString(36)}${items.length}${Math.random().toString(16).slice(2, 6)}`;
}

/** 添加条目；第 >3 条返回 warn=true（软限制：提示但不阻止） */
export function addItem(plan: Plan, text: string): Plan & { warn?: boolean } {
  const trimmed = text.trim();
  if (!trimmed) {
    return plan;
  }

  const item: PlanItem = { id: nextId(plan.items), text: trimmed, done: false, focusMin: 0 };
  return {
    ...plan,
    items: [...plan.items, item],
    warn: plan.items.length >= 3 ? true : undefined,
  };
}

export function toggleItem(plan: Plan, id: string): Plan {
  return {
    ...plan,
    items: plan.items.map(item =>
      item.id === id ? { ...item, done: !item.done } : item,
    ),
  };
}

export function removeItem(plan: Plan, id: string): Plan {
  return { ...plan, items: plan.items.filter(item => item.id !== id) };
}

/** 番茄完成：把专注分钟累计到指定任务（E-FR8-2） */
export function bindFocus(plan: Plan, id: string, minutes: number): Plan {
  return {
    ...plan,
    items: plan.items.map(item =>
      item.id === id ? { ...item, focusMin: item.focusMin + minutes } : item,
    ),
  };
}
