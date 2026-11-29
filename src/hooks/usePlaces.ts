import { useCallback, useEffect, useState } from 'react';

// 步行路线（FR-5）：地点库。当前为降级版（无高德 Key）：保存常用地点 +
// 一键打开高德网页导航；填入 Key 后 M3 完整版可站内展示路线。

export type PlaceType = 'home' | 'lesson' | 'cafe';

export interface Place {
  id: string;
  name: string;
  addr: string;
  type: PlaceType;
}

const STORAGE_KEY = 'jinger.places';

function load(): Place[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((p): p is Place => p && typeof p.id === 'string' && typeof p.name === 'string')
      : [];
  } catch {
    return [];
  }
}

export function usePlaces() {
  const [places, setPlaces] = useState<Place[]>(() => load());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
    } catch {
      // 存储不可用时保持内存态
    }
  }, [places]);

  const add = useCallback((name: string, addr: string, type: PlaceType) => {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    setPlaces(prev => [
      ...prev,
      { id: `pl${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`, name: trimmed, addr: addr.trim(), type },
    ]);
  }, []);

  const remove = useCallback((id: string) => {
    setPlaces(prev => prev.filter(p => p.id !== id));
  }, []);

  return { places, add, remove };
}

/** 高德网页步行导航外链（降级版路线：无需 Key） */
export function amapWalkUrl(fromName: string, toName: string): string {
  return `https://ditu.amap.com/dir?from=${encodeURIComponent(fromName)}&to=${encodeURIComponent(toName)}&mode=walk`;
}
