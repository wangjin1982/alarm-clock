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

// FR-7 音乐区（右侧大区域版）：独立于左侧工作卡列，占满剩余宽度。
// 三皮肤（黑胶/歌词/进度条）在大舞台上展示；载体单例在 useMusic 模块层，换肤不打断播放。

interface MusicPaneProps {
  className?: string;
}

const SKINS: Array<{ id: MusicSkin; name: string }> = [
  { id: 'vinyl', name: '黑胶' },
  { id: 'lyric', name: '歌词' },
  { id: 'bar', name: '进度' },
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

/** 黑胶唱片（大尺寸）：播放旋转 + 唱针压盘；暂停唱针抬起 + 停转（老式碟机） */
function Vinyl({ spinning, label }: { spinning: boolean; label: string }) {
  return (
    <div className="relative flex h-72 w-72 items-center justify-center">
      <style>{`@keyframes vinyl-spin-pane { to { transform: rotate(360deg); } }`}</style>
      <div
        className="h-60 w-60 rounded-full shadow-2xl"
        style={{
          backgroundImage: 'repeating-radial-gradient(circle at center, #1c1c1c 0 3px, #101010 3px 6px)',
          animation: 'vinyl-spin-pane 3.2s linear infinite',
          animationPlayState: spinning ? 'running' : 'paused',
        }}
      >
        <div className="flex h-full w-full items-center justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-tomato/90 shadow-inner">
            <span className="max-w-[4.5rem] truncate px-1 text-center text-xs font-bold leading-tight text-white">
              {label}
            </span>
          </div>
          <div className="absolute h-2 w-2 rounded-full bg-slate-200" />
        </div>
      </div>
      {/* 唱针 */}
      <div
        className="absolute right-4 top-0 h-28 w-2 origin-top rounded-full bg-slate-300 shadow-md transition-transform duration-500"
        style={{ transform: spinning ? 'rotate(30deg)' : 'rotate(5deg)' }}
      >
        <div className="mx-auto h-4 w-4 -translate-x-1 rounded-full bg-slate-400" />
      </div>
    </div>
  );
}

export function MusicPane({ className = '' }: MusicPaneProps) {
  const music = useMusic();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { provider, skin, playlistId, volume } = music.settings;

  const lyricLines = music.current?.lyrics ?? [];
  const lineIdx = provider === 'local' ? currentLineIndex(lyricLines, music.currentTime) : -1;
  const currentText = lineIdx >= 0 ? lyricLines[lineIdx].text : (music.current?.name ?? '——');
  const spinning = provider === 'iframe' ? true : music.playing;
  const trackLabel = music.current?.name.slice(0, 8) ?? 'Jinger';

  // 切到外链歌单源时停掉本地声源，防止两路同时响
  useEffect(() => {
    if (provider === 'iframe') {
      music.pauseLocal();
    }
  }, [provider, music]);

  const summary = provider === 'iframe'
    ? (playlistId ? '歌单播放中' : '未配置歌单')
    : music.current
      ? (music.playing ? '播放中' : '已暂停')
      : '未选择音乐';

  return (
    <div className={`glass-panel flex min-w-0 flex-1 flex-col p-5 ${className}`}>
      {/* 头部：标题 + 源/皮肤切换 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-slate-200">
          <Disc3 size={20} className="text-tomato" />
          <span className="font-medium">音乐区</span>
          <span className="text-xs text-slate-500">{summary}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-white/5 p-0.5">
            {PROVIDERS.map(p => (
              <button
                key={p.id}
                onClick={() => music.update({ provider: p.id })}
                className={`rounded-md px-3 py-1.5 text-xs transition-colors ${
                  provider === p.id ? 'bg-tomato/20 text-tomato' : 'text-slate-400 hover:bg-white/10'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg bg-white/5 p-0.5">
            {SKINS.map(s => (
              <button
                key={s.id}
                onClick={() => music.update({ skin: s.id })}
                className={`rounded-md px-3 py-1.5 text-xs transition-colors ${
                  skin === s.id ? 'bg-tomato/20 text-tomato' : 'text-slate-400 hover:bg-white/10'
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 大舞台 */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-4">
        {skin === 'vinyl' && (
          <div className="flex flex-col items-center">
            <Vinyl spinning={spinning} label={provider === 'iframe' ? 'Jinger' : trackLabel} />
            <p className="mt-3 text-lg text-slate-200">
              {provider === 'iframe' ? '网易云歌单' : (music.current?.name ?? '未播放')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {provider === 'local'
                ? (music.playing ? '播放中 · 唱针压盘' : '已暂停 · 唱针抬起')
                : '外链歌单播放中'}
            </p>
          </div>
        )}

        {skin === 'lyric' && (
          <div className="w-full max-w-md px-6 text-center">
            <p className="text-sm text-slate-500">
              {lineIdx > 0 ? lyricLines[lineIdx - 1].text : ' '}
            </p>
            <p className="my-3 text-3xl font-medium leading-snug text-slate-100">{currentText}</p>
            <p className="text-sm text-slate-500">
              {lineIdx >= 0 && lineIdx + 1 < lyricLines.length ? lyricLines[lineIdx + 1].text : ' '}
            </p>
            <p className="mt-4 text-[11px] text-slate-500">
              {provider === 'local'
                ? (lineIdx >= 0 ? `${fmtTime(music.currentTime)} / ${fmtTime(music.duration)}` : '等待歌词…（选文件时带同名 .lrc 自动配词）')
                : '外链歌单不支持逐行歌词，请切「本地音乐」'}
            </p>
          </div>
        )}

        {skin === 'bar' && (
          <div className="w-full max-w-md space-y-3 px-2">
            <div className="flex items-baseline justify-between">
              <span className="truncate text-base text-slate-200">
                {provider === 'iframe' ? '网易云歌单' : (music.current?.name ?? '未播放')}
              </span>
              <span className="shrink-0 text-sm tabular-nums text-slate-500">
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
                className="h-2 w-full accent-tomato"
              />
            ) : (
              <div className="h-2 w-full rounded-full bg-white/10" />
            )}
          </div>
        )}
      </div>

      {/* 源内容区 */}
      {provider === 'iframe' ? (
        <div className="space-y-2">
          <input
            type="text"
            value={playlistId}
            onChange={e => music.update({ playlistId: e.target.value.trim() })}
            placeholder="网易云歌单 ID（歌单页网址里的数字）"
            inputMode="numeric"
            className="w-full rounded-lg bg-white/10 px-3 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-tomato/50"
          />
          {playlistId ? (
            <iframe
              title="网易云歌单播放器"
              src={`https://music.163.com/outchain/player?type=0&id=${encodeURIComponent(playlistId)}&auto=1&height=130&frame=0`}
              frameBorder="no"
              marginWidth={0}
              marginHeight={0}
              width="100%"
              height={130}
            />
          ) : (
            <p className="rounded-xl bg-white/5 px-3 py-3 text-xs leading-relaxed text-slate-500">
              打开网易云音乐网页版 → 复制歌单页网址里的数字 ID 粘贴到这里，即可嵌入官方外链播放器。
              要进度/歌词联动，切到「本地音乐」，或配合 YesPlayMusic 使用。
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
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
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 py-2.5 text-sm text-slate-300 transition-colors hover:bg-white/5"
          >
            <FolderOpen size={15} />
            选择音乐文件（同名 .lrc 自动配歌词）
          </button>
          {music.tracks.length > 0 && (
            <div className="max-h-32 space-y-0.5 overflow-y-auto">
              {music.tracks.map((track, i) => (
                <button
                  key={`${track.name}-${i}`}
                  onClick={() => music.playIndex(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    i === music.index ? 'bg-tomato/15 text-tomato' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Music2 size={13} className="shrink-0" />
                  <span className="truncate">{track.name}</span>
                  {track.lyrics.length > 0 && <MicVocal size={12} className="ml-auto shrink-0 text-slate-500" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 底部控制条（本地源；外链由官方播放器自带控制） */}
      {provider === 'local' && music.tracks.length > 0 && (
        <div className="mt-3 flex items-center gap-3 border-t border-white/10 pt-3">
          <button onClick={music.prev} className="rounded-lg bg-white/10 p-2.5 text-slate-300 transition-colors hover:bg-white/20" title="上一首">
            <SkipBack size={17} />
          </button>
          <button
            onClick={music.toggle}
            className="flex-1 rounded-lg bg-gradient-to-r from-tomato to-tomato-dark py-2.5 text-white shadow-lg transition-all hover:opacity-90 active:scale-95"
            title={music.playing ? '暂停' : '播放'}
          >
            {music.playing
              ? <Pause size={18} className="mx-auto" fill="currentColor" />
              : <Play size={18} className="mx-auto" fill="currentColor" />}
          </button>
          <button onClick={music.next} className="rounded-lg bg-white/10 p-2.5 text-slate-300 transition-colors hover:bg-white/20" title="下一首">
            <SkipForward size={17} />
          </button>
          <div className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2.5">
            <Volume2 size={14} className="shrink-0 text-slate-400" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={e => music.update({ volume: Number(e.target.value) })}
              className="h-1 w-24 accent-tomato"
            />
          </div>
        </div>
      )}
    </div>
  );
}
