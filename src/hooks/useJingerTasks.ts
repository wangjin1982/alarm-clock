import { useCallback, useEffect, useRef, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';

// 从 Jinger 云端读待办，并回写「完成」。待办只存 Jinger 一份，这里不做本地副本：
// 读到的就是唯一事实，点完成改的也是那一条 —— 不存在两边对不上的同步问题。
// 网络走 Tauri 的 plugin-http（Rust 侧），绕开 WebView 的 CORS；
// Jinger 用自签证书，所以开 danger.acceptInvalidCerts（地址是用户自己的服务器）。

export interface JingerTask {
  task_id: string;
  title: string;
  due_date: string | null;
  status: 'todo' | 'done' | 'overdue';
  source: 'call_plan' | 'review' | 'manual' | 'note';
  opportunity_id: string | null;
}

export interface JingerConfig {
  base: string;
  apiKey: string;
}

/** 按 Jinger 的 JSON 形状取字段（后端 TaskResponse）。 */
function toTask(raw: Record<string, unknown>): JingerTask {
  return {
    task_id: String(raw.task_id ?? ''),
    title: String(raw.title ?? ''),
    due_date: (raw.due_date as string | null) ?? null,
    status: (raw.status as JingerTask['status']) ?? 'todo',
    source: (raw.source as JingerTask['source']) ?? 'manual',
    opportunity_id: (raw.opportunity_id as string | null) ?? null,
  };
}

/** 发一个 Jinger API 请求：Tauri 里走 Rust http，浏览器/ dev 里走原生 fetch。 */
async function jingerFetch(
  cfg: JingerConfig,
  path: string,
  init: { method?: string; body?: string } = {},
): Promise<Response> {
  const url = `${cfg.base.replace(/\/+$/, '')}${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey}`,
  };
  const options = { method: init.method ?? 'GET', headers, body: init.body };

  if (isTauri()) {
    const http = await import('@tauri-apps/plugin-http');
    // 自签证书:只对用户自己配置的 Jinger 地址放行无效证书
    return http.fetch(url, {
      ...options,
      danger: { acceptInvalidCerts: true, acceptInvalidHostnames: true },
    } as Parameters<typeof http.fetch>[1]);
  }
  return fetch(url, options);
}

export interface UseJingerTasks {
  tasks: JingerTask[];
  loading: boolean;
  error: string | null;
  configured: boolean;
  lastSync: number | null;
  refresh: () => Promise<void>;
  complete: (taskId: string) => Promise<void>;
  completing: string | null;
}

export function useJingerTasks(config: JingerConfig): UseJingerTasks {
  const configured = Boolean(config.base && config.apiKey);
  const [tasks, setTasks] = useState<JingerTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [completing, setCompleting] = useState<string | null>(null);
  // 防止把旧请求的结果盖到新配置上（改了地址/Key 之后）
  const configKey = `${config.base}|${config.apiKey}`;
  const configRef = useRef(configKey);
  configRef.current = configKey;

  const refresh = useCallback(async () => {
    if (!configured) {
      setTasks([]);
      setError(null);
      return;
    }
    const keyAtStart = configKey;
    setLoading(true);
    setError(null);
    try {
      const res = await jingerFetch(config, '/api/tasks?status=todo');
      if (!res.ok) {
        // 401 最常见:凭证没填对 / 已在 Jinger 里吊销
        setError(
          res.status === 401
            ? '凭证无效或已吊销，请到 Jinger「用户管理」重新生成'
            : `读取待办失败（${res.status}）`,
        );
        setTasks([]);
        return;
      }
      const data = (await res.json()) as Record<string, unknown>[];
      if (configRef.current !== keyAtStart) return; // 配置已变,丢弃旧结果
      setTasks(data.map(toTask));
      setLastSync(Date.now());
    } catch (e) {
      if (configRef.current !== keyAtStart) return;
      setError(`连不上 Jinger：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  }, [config.apiKey, config.base, configKey, configured]);

  useEffect(() => {
    void refresh();
    // 每次配置变化就拉一次；之后靠定时轮询
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const complete = useCallback(
    async (taskId: string) => {
      if (!configured || completing) return;
      setCompleting(taskId);
      // 乐观移除：点下去立刻消失，失败再放回来
      const snapshot = tasks;
      setTasks(prev => prev.filter(t => t.task_id !== taskId));
      try {
        const res = await jingerFetch(config, `/api/tasks/${taskId}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'done' }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch (e) {
        setTasks(snapshot);
        setError(`标记完成失败：${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setCompleting(null);
      }
    },
    [completing, config, configured, tasks],
  );

  return { tasks, loading, error, configured, lastSync, refresh, complete, completing };
}
