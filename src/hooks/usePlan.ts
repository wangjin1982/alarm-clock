import { useCallback, useEffect, useState } from 'react';
import { addItem, bindFocus, newPlan, rollOver, toggleItem, removeItem, type Plan } from '../utils/plan';
import { getTodayKey } from '../utils/date';

// 待办项（FR-8）：会话级清单——存 sessionStorage，进程/页面关闭即自动清空（用户拍板 2026-11-30）
const STORAGE_KEY = 'jinger.plan';

function load(): Plan {
  if (typeof window === 'undefined') {
    return newPlan(getTodayKey());
  }

  try {
    const parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Plan | null;
    if (parsed && typeof parsed.date === 'string' && Array.isArray(parsed.items)) {
      return parsed;
    }
  } catch {
    // 落到默认
  }
  return newPlan(getTodayKey());
}

export function usePlan() {
  const [plan, setPlan] = useState<Plan>(() => rollOver(load(), getTodayKey()));

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
    } catch {
      // 存储不可用时保持内存态
    }
  }, [plan]);

  const add = useCallback((text: string): boolean => {
    let warned = false;
    setPlan(prev => {
      const result = addItem(prev, text);
      warned = result.warn === true;
      return { date: result.date, items: result.items };
    });
    return warned;
  }, []);

  const toggle = useCallback((id: string) => {
    setPlan(prev => toggleItem(prev, id));
  }, []);

  const remove = useCallback((id: string) => {
    setPlan(prev => removeItem(prev, id));
  }, []);

  const focus = useCallback((id: string, minutes: number) => {
    setPlan(prev => bindFocus(prev, id, minutes));
  }, []);

  return { plan, add, toggle, remove, focus };
}
