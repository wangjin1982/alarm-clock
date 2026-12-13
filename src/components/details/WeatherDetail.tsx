import { useEffect, useState } from 'react';
import { Cloud, MapPin, RefreshCw, Volume2, Loader2, LocateFixed, PenLine } from 'lucide-react';
import { useWeather, type WeatherAlarm } from '../../hooks/useWeather';
import { useLocation } from '../../hooks/useLocation';
import { pickQuote } from '../../utils/quotes';
import { getTodayKey } from '../../utils/date';

// 天气详情（右侧大面板）：当前 + 未来5小时逐小时 + 人话提示 + 缓存降级 + 手动城市。
// hooks 留在本组件内（定位/轮询副作用自包含），摘要经 onSummaryChange 报给左列。

export interface WeatherSummary {
  icon: string;
  temperature: number;
  city: string;
}

interface WeatherDetailProps {
  nickname: string;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  amapKey?: string;
  amapSecurityCode?: string;
  /** App 统一管理的闹钟状态（与闹钟面板共享同一份） */
  alarms?: WeatherAlarm[];
  setAlarms?: React.Dispatch<React.SetStateAction<WeatherAlarm[]>>;
  /** 天气数据变化时上报摘要（供左列行展示），无数据时上报 null */
  onSummaryChange?: (summary: WeatherSummary | null) => void;
}

const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

export function WeatherDetail({
  nickname,
  notificationsEnabled,
  soundEnabled,
  amapKey,
  amapSecurityCode,
  alarms,
  setAlarms,
  onSummaryChange,
}: WeatherDetailProps) {
  const location = useLocation({ amapKey, amapSecurityCode });
  const [cityInput, setCityInput] = useState('');
  const quote = pickQuote(getTodayKey());
  const { weather, loading, error, hourlyRows, rainLine, fromCache, updatedAt, fetchWeather, speakWeather } = useWeather({
    initialCity: location.city,
    coordinates: location.coordinates,
    nickname,
    notificationsEnabled,
    soundEnabled,
    alarms,
    setAlarms,
  });

  useEffect(() => {
    onSummaryChange?.(
      weather
        ? { icon: weather.icon, temperature: weather.temperature, city: weather.city }
        : null,
    );
  }, [weather, onSummaryChange]);

  useEffect(() => {
    if (location.loading) {
      return;
    }

    void fetchWeather(location.city, location.coordinates, location.city);
  }, [location.loading, location.city, location.coordinates, fetchWeather]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchWeather(location.city, location.coordinates, location.city);
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [location.city, location.coordinates, fetchWeather]);

  const handleSpeak = () => {
    if (weather) {
      speakWeather(weather);
    }
  };

  const refreshWeather = () => {
    void fetchWeather(location.city, location.coordinates, location.city);
  };

  return (
    <div className="glass-panel flex min-w-0 flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-slate-200">
          <Cloud size={20} className="text-sky-light" />
          <span className="font-medium">天气</span>
          <span className="text-xs text-slate-500">
            {weather
              ? `${weather.icon} ${weather.temperature}° ${weather.description} · ${weather.city}`
              : (loading || location.loading) ? '定位中…' : '暂无数据'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => void location.refreshLocation()}
            disabled={location.loading}
            className="rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-50"
            title="重新定位"
          >
            <LocateFixed size={14} className={location.loading ? 'animate-pulse' : ''} />
          </button>
          <button
            onClick={refreshWeather}
            disabled={loading}
            className="rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-50"
            title="刷新天气"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={handleSpeak}
            disabled={!weather}
            className="rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20 disabled:opacity-50"
            title="语音播报"
          >
            <Volume2 size={14} />
          </button>
        </div>
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        {weather ? (
          <div className="flex items-center gap-5 rounded-2xl bg-white/5 p-5">
            <span className="text-6xl">{weather.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <MapPin size={13} className="shrink-0 text-slate-400" />
                <span className="truncate text-base font-medium">{weather.city}</span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl font-bold">{weather.temperature}°</span>
                <span className="text-base text-slate-400">{weather.description}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                湿度 {weather.humidity}% · 风速 {weather.windSpeed}m/s
              </div>
            </div>

            {/* 激励金句：卡片右侧，右对齐加粗 */}
            <div className="ml-auto shrink-0 self-center text-right">
              <p className="max-w-sm text-sm font-semibold leading-relaxed text-slate-300" style={{ fontFamily: "'Microsoft YaHei', '微软雅黑', sans-serif" }}>
                {quote.text}
              </p>
              <p className="mt-1 text-[11px] text-slate-500" style={{ fontFamily: "'Microsoft YaHei', '微软雅黑', sans-serif" }}>—— {quote.author}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-white/5 p-8 text-sm text-slate-500">
            {loading || location.loading ? (
              <>
                <Loader2 size={15} className="animate-spin text-sky-400" />
                <span>正在获取当前位置和天气...</span>
              </>
            ) : (
              <span>暂无天气数据，点右上角刷新重试</span>
            )}
          </div>
        )}

        {rainLine && (
          <div className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${
            rainLine.includes('下雨') || rainLine.includes('正在下雨')
              ? 'border-tomato/25 bg-tomato/10 text-tomato'
              : 'border-white/10 bg-white/5 text-slate-400'
          }`}>
            {rainLine}
          </div>
        )}

        {hourlyRows.length > 0 && (
          <div className="grid grid-cols-6 gap-2 rounded-2xl bg-white/5 p-3">
            {hourlyRows.slice(0, 6).map(row => (
              <div key={row.time} className="flex flex-col items-center gap-1 py-1">
                <span className="text-[11px] text-slate-400">{row.clock}</span>
                <span className="text-2xl leading-none">{row.icon}</span>
                <span className="text-sm tabular-nums text-slate-300">{row.temp}°</span>
                <span className={`text-xs tabular-nums ${row.precip >= 50 ? 'font-medium text-tomato' : 'text-slate-500'}`}>
                  {row.precip}%
                </span>
              </div>
            ))}
          </div>
        )}

        {fromCache && updatedAt && (
          <p className="text-xs text-amber-300">
            ⚠ 网络不可用，显示 {new Date(updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} 的缓存
          </p>
        )}

        {error && !fromCache && (
          <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        {!location.loading && location.statusText && (
          <p className={`text-xs ${
            location.source === 'system'
              ? (location.error ? 'text-amber-300' : 'text-emerald-400/90')
              : 'text-slate-500'
          }`}>
            {location.statusText}
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          <PenLine size={14} className="shrink-0 text-slate-500" />
          <input
            type="text"
            value={cityInput}
            onChange={(event) => setCityInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && cityInput.trim()) {
                location.setCity(cityInput);
                setCityInput('');
              }
            }}
            placeholder={`手动输入城市，如：${location.city === '杭州' ? '上海' : '杭州'}`}
            maxLength={30}
            className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/50"
          />
          <button
            onClick={() => {
              if (cityInput.trim()) {
                location.setCity(cityInput);
                setCityInput('');
              }
            }}
            disabled={!cityInput.trim()}
            className="shrink-0 rounded-lg bg-sky-500/20 px-4 py-2 text-sm text-sky-300 transition-colors hover:bg-sky-500/30 disabled:opacity-40"
          >
            使用
          </button>
        </div>

        {/* 激励金句已移至当前天气卡片右侧 */}
      </div>
    </div>
  );
}
