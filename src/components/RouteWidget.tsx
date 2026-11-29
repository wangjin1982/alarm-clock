import { useMemo, useState } from 'react';
import { Footprints, MapPin, Plus, Trash2 } from 'lucide-react';
import { amapWalkUrl, usePlaces, type PlaceType } from '../hooks/usePlaces';
import { SectionCard } from './SectionCard';

interface RouteWidgetProps {
  expanded: boolean;
  onToggle: () => void;
}

const TYPE_LABELS: Record<PlaceType, string> = {
  home: '家',
  lesson: '上课点',
  cafe: '咖啡屋',
};

const TYPE_OPTIONS: PlaceType[] = ['lesson', 'cafe', 'home'];

export function RouteWidget({ expanded, onToggle }: RouteWidgetProps) {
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
      window.open(amapWalkUrl(from.name + (from.addr ? from.addr : ''), to.name + (to.addr ? to.addr : '')), '_blank');
    }
  };

  const submit = () => {
    add(name, addr, type);
    setName('');
    setAddr('');
  };

  return (
    <SectionCard
      icon={<Footprints size={18} />}
      iconColor="text-tomato"
      title="步行路线"
      expanded={expanded}
      onToggle={onToggle}
      summary={
        <span className="truncate">
          {from && to
            ? `${from.name} → ${to.name}`
            : '先添加常用地点'}
        </span>
      }
    >
      <div className="space-y-2">
        {(['from', 'to'] as const).map(side => {
          const selected = (side === 'from' ? from : to)?.id ?? '';
          return (
            <div key={side} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-xs text-slate-500">{side === 'from' ? '从' : '去'}</span>
              <select
                value={selected}
                onChange={e => (side === 'from' ? setFromId : setToId)(e.target.value)}
                className="min-w-0 flex-1 rounded-lg bg-white/10 px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-tomato/50"
              >
                <option value="">默认建议</option>
                {places.map(p => (
                  <option key={p.id} value={p.id}>{p.name}（{TYPE_LABELS[p.type]}）</option>
                ))}
              </select>
              {side === 'from' && (
                <button
                  onClick={() => {
                    const f = from?.id ?? '';
                    const t = to?.id ?? '';
                    setFromId(t);
                    setToId(f);
                  }}
                  className="shrink-0 rounded-lg bg-white/10 px-2 py-2 text-xs text-slate-300 transition-colors hover:bg-white/20"
                  title="去程/回程互换"
                >
                  ⇄
                </button>
              )}
            </div>
          );
        })}

        <button
          onClick={openNavigation}
          disabled={!canNavigate}
          className="w-full rounded-lg bg-gradient-to-r from-tomato to-tomato-dark py-2 text-sm font-medium text-white shadow-lg transition-all hover:opacity-90 active:scale-95 disabled:opacity-40"
        >
          🚶 打开高德步行导航
        </button>
        <p className="text-[11px] leading-relaxed text-slate-500">
          当前为降级版：在新标签页打开高德网页规划步行路线（去程/回程=交换起终点）。
          填入高德 Key 后可在工作台内直接看路线与耗时。
        </p>
      </div>

      <div className="mt-3 space-y-1">
        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">常用地点</p>
        {places.length === 0 ? (
          <p className="rounded-xl bg-white/5 px-3 py-2 text-xs text-slate-500">
            添加「上课点 / 咖啡屋 / 家」，查路线就不用每次翻地图了。
          </p>
        ) : (
          places.map(p => (
            <div key={p.id} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-1.5">
              <MapPin size={12} className="shrink-0 text-tomato" />
              <span className="min-w-0 flex-1 truncate text-xs">
                {p.name}
                {p.addr && <span className="text-slate-500"> · {p.addr}</span>}
              </span>
              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-400">
                {TYPE_LABELS[p.type]}
              </span>
              <button
                onClick={() => remove(p.id)}
                className="shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10"
                title="删除"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="名称，如：星巴克万象城店"
          maxLength={20}
          className="min-w-0 flex-1 rounded-lg bg-white/10 px-2 py-2 text-xs placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
        />
        <input
          type="text"
          value={addr}
          onChange={e => setAddr(e.target.value)}
          placeholder="地址/商圈（可选）"
          maxLength={30}
          className="min-w-0 flex-1 rounded-lg bg-white/10 px-2 py-2 text-xs placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
        />
        <select
          value={type}
          onChange={e => setType(e.target.value as PlaceType)}
          className="shrink-0 rounded-lg bg-white/10 px-1 py-2 text-xs focus:outline-none"
        >
          {TYPE_OPTIONS.map(t => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
        <button
          onClick={submit}
          disabled={!name.trim()}
          className="shrink-0 rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-40"
          title="添加地点"
        >
          <Plus size={13} />
        </button>
      </div>
    </SectionCard>
  );
}
