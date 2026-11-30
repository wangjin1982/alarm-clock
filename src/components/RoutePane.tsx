import { useMemo, useState } from 'react';
import { ArrowLeftRight, Footprints, MapPin, Navigation, Plus, Trash2 } from 'lucide-react';
import { amapWalkUrl, usePlaces, type PlaceType } from '../hooks/usePlaces';

// FR-5 步行路线（右侧大区域版）：从/去大选择器 + 一键高德导航 + 地点库管理。
// 当前为降级版（无高德 Key）——外链打开高德网页规划；填 Key 后此处升级为站内地图。

interface RoutePaneProps {
  className?: string;
}

const TYPE_LABELS: Record<PlaceType, string> = {
  home: '家',
  lesson: '上课点',
  cafe: '咖啡屋',
};

const TYPE_OPTIONS: PlaceType[] = ['lesson', 'cafe', 'home'];

export function RoutePane({ className = '' }: RoutePaneProps) {
  const { places, add, remove } = usePlaces();
  const [name, setName] = useState('');
  const [addr, setAddr] = useState('');
  const [type, setType] = useState<PlaceType>('cafe');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');

  // 默认：起点=第一个上课点，终点=第一个咖啡屋
  const defaults = useMemo(() => ({
    from: places.find(p => p.type === 'lesson') ?? places[0],
    to: places.find(p => p.type === 'cafe') ?? places[1],
  }), [places]);
  const from = places.find(p => p.id === fromId) ?? defaults.from;
  const to = places.find(p => p.id === toId) ?? defaults.to;
  const canNavigate = Boolean(from && to && from.id !== to.id);

  const openNavigation = () => {
    if (canNavigate && from && to) {
      window.open(amapWalkUrl(from.name + (from.addr ?? ''), to.name + (to.addr ?? '')), '_blank');
    }
  };

  const submit = () => {
    add(name, addr, type);
    setName('');
    setAddr('');
  };

  const placeSelect = (side: 'from' | 'to') => {
    const selected = (side === 'from' ? from : to)?.id ?? '';
    return (
      <select
        value={selected}
        onChange={e => (side === 'from' ? setFromId : setToId)(e.target.value)}
        className="min-w-0 flex-1 rounded-xl bg-white/10 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-tomato/50"
      >
        <option value="">默认建议</option>
        {places.map(p => (
          <option key={p.id} value={p.id}>{p.name}（{TYPE_LABELS[p.type]}）</option>
        ))}
      </select>
    );
  };

  return (
    <div className={`glass-panel flex min-w-0 flex-1 flex-col p-5 ${className}`}>
      {/* 头部 */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-slate-200">
          <Footprints size={20} className="text-tomato" />
          <span className="font-medium">步行路线</span>
          <span className="text-xs text-slate-500">
            {from && to
              ? `${from.name} → ${to.name}`
              : '先在下方添加常用地点'}
          </span>
        </div>
        <span className="rounded-lg bg-white/10 px-2 py-1 text-[10px] text-slate-400">降级版 · 外链导航</span>
      </div>

      {/* 从/去 + 互换 + 导航 */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-sm text-slate-400">从</span>
          {placeSelect('from')}
          <button
            onClick={() => {
              const f = from?.id ?? '';
              const t = to?.id ?? '';
              setFromId(t);
              setToId(f);
            }}
            className="shrink-0 rounded-xl bg-white/10 px-3 py-3 text-slate-300 transition-colors hover:bg-white/20"
            title="去程/回程互换"
          >
            <ArrowLeftRight size={16} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-sm text-slate-400">去</span>
          {placeSelect('to')}
          <div className="w-[42px] shrink-0" />
        </div>
        <button
          onClick={openNavigation}
          disabled={!canNavigate}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-tomato to-tomato-dark py-3 text-sm font-medium text-white shadow-lg transition-all hover:opacity-90 active:scale-95 disabled:opacity-40"
        >
          <Navigation size={15} />
          打开高德步行导航{from && to && from.id !== to.id ? `（${from.name} → ${to.name}）` : ''}
        </button>
        <p className="text-[11px] leading-relaxed text-slate-500">
          下课前 10 分钟查「咖啡屋 → 上课点」，点 ⇄ 一键换向。
          填入高德 Key 后这里会升级为站内地图：周边咖啡屋按步行时间排序、直接看路线详情。
        </p>
      </div>

      {/* 地点库 */}
      <div className="mt-4 flex min-h-0 flex-1 flex-col">
        <p className="mb-1.5 text-[11px] uppercase tracking-[0.2em] text-slate-500">常用地点</p>
        {places.length === 0 ? (
          <p className="rounded-xl bg-white/5 px-4 py-4 text-sm leading-relaxed text-slate-500">
            添加「上课点 / 咖啡屋 / 家」三类地点——查路线就不用每次翻地图了。
            建议：上课点填琴行名，咖啡屋填你常去的那家。
          </p>
        ) : (
          <div className="grid min-h-0 grid-cols-2 gap-2 overflow-y-auto pr-1">
            {places.map(p => (
              <div key={p.id} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2.5">
                <MapPin size={14} className="shrink-0 text-tomato" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{p.name}</div>
                  {p.addr && <div className="truncate text-[11px] text-slate-500">{p.addr}</div>}
                </div>
                <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-400">
                  {TYPE_LABELS[p.type]}
                </span>
                <button
                  onClick={() => remove(p.id)}
                  className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10"
                  title="删除"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 添加地点 */}
      <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="名称，如：星巴克万象城店"
          maxLength={20}
          className="min-w-0 flex-[2] rounded-xl bg-white/10 px-3 py-2.5 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
        />
        <input
          type="text"
          value={addr}
          onChange={e => setAddr(e.target.value)}
          placeholder="地址/商圈（可选）"
          maxLength={30}
          className="min-w-0 flex-[2] rounded-xl bg-white/10 px-3 py-2.5 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
        />
        <select
          value={type}
          onChange={e => setType(e.target.value as PlaceType)}
          className="shrink-0 rounded-xl bg-white/10 px-2 py-2.5 text-sm focus:outline-none"
        >
          {TYPE_OPTIONS.map(t => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
        <button
          onClick={submit}
          disabled={!name.trim()}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-white/10 px-4 py-2.5 text-sm text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-40"
          title="添加地点"
        >
          <Plus size={14} />
          添加
        </button>
      </div>
    </div>
  );
}
