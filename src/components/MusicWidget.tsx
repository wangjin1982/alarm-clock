import { useEffect, useRef } from 'react';
import {
  Disc3,
  FolderOpen,
  MicVocal,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';
import { currentLineIndex } from '../utils/lrc';
import { useMusic, type MusicProvider, type MusicSkin } from '../hooks/useMusic';
import { SectionCard } from './SectionCard';

interface MusicWidgetProps {
  expanded: boolean;
  onToggle: () => void;
}

const SKINS: Array<{ id: MusicSkin; name: string }> = [
  { id: 'bar', name: '进度' },
  { id: 'lyric', name: '歌词' },
  { id: 'vinyl', name: '黑胶' },
];

const PROVIDERS: Array<{ id: MusicProvider; name: string }> = [
  { id: 'iframe', name: '网易云歌单' },
  { id: 'local', name: '本地音乐' },
];

function fmtTime(t: number): string {
  if (!Number.isFinite(t) || t < 0) {
    return '0:00';
  }
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** 黑胶唱片：播放旋转 + 唱针压盘；暂停唱针抬起 + 停转（老式碟机） */
function Vinyl({ spinning, label }: { spinning: boolean; label: string }) {
  return (
    <div className="relative mx-auto flex h-40 w-40 items-center justify-center">
      <style>{`@keyframes vinyl-spin { to { transform: rotate(360deg); } }`}</style>
      <div
        className="h-36 w-36 rounded-full shadow-2xl"
        style={{
          backgroundImage: 'repeating-radial-gradient(circle at center, #1c1c1c 0 2px, #101010 2px 4px)',
          animation: 'vinyl-spin 3.2s linear infinite',
          animationPlayState: spinning ? 'running' : 'paused',
        }}
      >
        <div className="flex h-full w-full items-center justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-tomato/90 shadow-inner">
            <span className="max-w-[3.4rem] truncate px-1 text-center text-[9px] font-bold leading-tight text-white">
              {label}
            </span>
          </div>
          <div className="absolute h-1.5 w-1.5 rounded-full bg-slate-200" />
        </div>
      </div>
      {/* 唱针 */}
      <div
        className="absolute right-2 top-1 h-16 w-1.5 origin-top rounded-full bg-slate-300 shadow-md transition-transform duration-500"
        style={{ transform: spinning ? 'rotate(28deg)' : 'rotate(6deg)' }}
      >
        <div className="mx-auto h-3 w-3 -translate-x-[3px] rounded-full bg-slate-400" />
      </div>
    </div>
  );
}

export function MusicWidget({ expanded, onToggle }: MusicWidgetProps) {
  const music = useMusic();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { provider, skin, playlistId, volume } = music.settings;

  // 切到外链歌单源时停掉本地声源，防止两路同时响（review I-4）
  useEffect(() => {
    if (provider === 'iframe') {
      music.pauseLocal();
    }
  }, [provider, music]);

  const lyricLines = music.current?.lyrics ?? [];
  const lineIdx = provider === 'local'
    ? currentLineIndex(lyricLines, music.currentTime)
    : -1;
  const currentText = lineIdx >= 0 ? lyricLines[lineIdx].text : (music.current?.name ?? '——');
  const spinning = provider === 'iframe' ? true : music.playing;

  const summary = provider === 'iframe'
    ? playlistId ? '歌单播放中' : '未配置歌单'
    : music.current
      ? `${music.playing ? '▶' : '⏸'} ${music.current.name}`
      : '未选择音乐';

  const trackLabel = music.current?.name.slice(0, 6) ?? 'Jinger';

  return (
    <SectionCard
      icon={<Disc3 size={18} />}
      iconColor="text-tomato"
      title="音乐"
      expanded={expanded}
      onToggle={onToggle}
      summary={<span className="truncate">{summary}</span>}
    >
      {/* 源与皮肤切换 */}
      <div className="mb-3 flex items-center gap-2">
        <div className="flex flex-1 rounded-lg bg-white/5 p-0.5">
          {PROVIDERS.map(p => (
            <button
              key={p.id}
              onClick={() => music.update({ provider: p.id })}
              className={`flex-1 rounded-md px-2 py-1.5 text-xs transition-colors ${
                provider === p.id ? 'bg-tomato/20 text-tomato' : 'text-slate-400 hover:bg-white/10'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="flex flex-1 rounded-lg bg-white/5 p-0.5">
          {SKINS.map(s => (
            <button
              key={s.id}
              onClick={() => music.update({ skin: s.id })}
              className={`flex-1 rounded-md px-2 py-1.5 text-xs transition-colors ${
                skin === s.id ? 'bg-tomato/20 text-tomato' : 'text-slate-400 hover:bg-white/10'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {provider === 'iframe' ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={playlistId}
              onChange={e => music.update({ playlistId: e.target.value.trim() })}
              placeholder="网易云歌单 ID（歌单页网址里的数字）"
              inputMode="numeric"
              className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
            />
          </div>
          {playlistId ? (
            <iframe
              title="网易云歌单播放器"
              src={`https://music.163.com/outchain/player?type=0&id=${encodeURIComponent(playlistId)}&auto=1&height=86&frame=0`}
              frameBorder="no"
              marginWidth={0}
              marginHeight={0}
              width="100%"
              height={86}
            />
          ) : (
            <p className="rounded-xl bg-white/5 px-3 py-3 text-xs leading-relaxed text-slate-500">
              打开网易云音乐网页版 → 复制歌单页网址里的数字 ID 粘贴到这里，即可嵌入官方外链播放器。
              要进度/歌词联动，切到「本地音乐」，或配合 YesPlayMusic 使用。
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="audio/*,.lrc"
            className="hidden"
            onChange={e => {
              if (e.target.files && e.target.files.length > 0) {
                void music.loadFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 py-3 text-sm text-slate-300 transition-colors hover:bg-white/5"
          >
            <FolderOpen size={15} />
            选择音乐文件（同名 .lrc 自动配歌词）
          </button>

          {music.tracks.length > 0 && (
            <div className="max-h-28 space-y-0.5 overflow-y-auto">
              {music.tracks.map((track, i) => (
                <button
                  key={`${track.name}-${i}`}
                  onClick={() => music.playIndex(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                    i === music.index ? 'bg-tomato/15 text-tomato' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Music2 size={12} className="shrink-0" />
                  <span className="truncate">{track.name}</span>
                  {track.lyrics.length > 0 && <MicVocal size={11} className="ml-auto shrink-0 text-slate-500" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── 皮肤区 ── */}
      <div className="mt-3">
        {skin === 'vinyl' && (
          <div className="py-2">
            <Vinyl spinning={spinning} label={provider === 'iframe' ? 'Jinger' : trackLabel} />
            <p className="mt-2 text-center text-sm text-slate-300">
              {provider === 'iframe' ? '网易云歌单' : (music.current?.name ?? '未播放')}
            </p>
            <p className="text-center text-[11px] text-slate-500">
              {provider === 'local' && music.playing ? '播放中 · 唱针压盘' : provider === 'local' ? '已暂停 · 唱针抬起' : '外链歌单播放中'}
            </p>
          </div>
        )}

        {skin === 'lyric' && (
          <div className="rounded-xl bg-white/5 px-4 py-5 text-center">
            <p className="text-lg font-medium leading-snug text-slate-100">{currentText}</p>
            <p className="mt-1 text-xs text-slate-500">
              {provider === 'local'
                ? (lineIdx >= 0 ? `${fmtTime(music.currentTime)} / ${fmtTime(music.duration)}` : '等待歌词…')
                : '外链歌单不支持逐行歌词，请切「本地音乐」'}
            </p>
          </div>
        )}

        {skin === 'bar' && (
          <div className="space-y-2 rounded-xl bg-white/5 px-3 py-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="truncate">{provider === 'iframe' ? '网易云歌单' : (music.current?.name ?? '未播放')}</span>
              <span className="tabular-nums text-slate-500">
                {provider === 'local' ? `${fmtTime(music.currentTime)} / ${fmtTime(music.duration)}` : '进度由外链渲染'}
              </span>
            </div>
            {provider === 'local' ? (
              <input
                type="range"
                min={0}
                max={music.duration || 0}
                step={1}
                value={Math.min(music.currentTime, music.duration || 0)}
                onChange={e => music.seek(Number(e.target.value))}
                className="h-1.5 w-full accent-tomato"
              />
            ) : (
              <div className="h-1.5 w-full rounded-full bg-white/10" />
            )}
          </div>
        )}
      </div>

      {/* 本地播放控制（iframe 源由官方播放器自带控制） */}
      {provider === 'local' && music.tracks.length > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <button onClick={music.prev} className="rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20" title="上一首">
            <SkipBack size={15} />
          </button>
          <button
            onClick={music.toggle}
            className="flex-1 rounded-lg bg-gradient-to-r from-tomato to-tomato-dark py-2 text-white shadow-lg transition-all hover:opacity-90 active:scale-95"
            title={music.playing ? '暂停' : '播放'}
          >
            {music.playing ? <Pause size={16} className="mx-auto" fill="currentColor" /> : <Play size={16} className="mx-auto" fill="currentColor" />}
          </button>
          <button onClick={music.next} className="rounded-lg bg-white/10 p-2 text-slate-300 transition-colors hover:bg-white/20" title="下一首">
            <SkipForward size={15} />
          </button>
          <div className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1.5">
            <Volume2 size={13} className="shrink-0 text-slate-400" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={e => music.update({ volume: Number(e.target.value) })}
              className="h-1 w-16 accent-tomato"
            />
          </div>
        </div>
      )}
    </SectionCard>
  );
}
