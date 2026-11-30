import { useRef } from 'react';
import {
  Disc3,
  FolderOpen,
  LogOut,
  MicVocal,
  Music2,
  Pause,
  Play,
  QrCode,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';
import { currentLineIndex } from '../utils/lrc';
import { useMusic, type MusicProvider, type MusicSkin } from '../hooks/useMusic';

// FR-7 音乐区（右侧大区域版）：独立于左侧工作卡列，占满剩余宽度。
// 三源：网易云歌单外链 / 本地文件 / 网易云账号（扫码登录完整版，M3-2）。
// 载体单例在 useMusic 模块层，换皮肤/换源不打断播放。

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
  { id: 'netease', name: '网易云账号' },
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

  // 歌词：本地=文件配对 lrc；网易云=接口 lrc；外链=不支持
  const lyricLines = provider === 'local'
    ? (music.current?.lyrics ?? [])
    : provider === 'netease'
      ? music.neteaseLyrics
      : [];
  const lineIdx = provider !== 'iframe' ? currentLineIndex(lyricLines, music.currentTime) : -1;
  const currentText = lineIdx >= 0 ? lyricLines[lineIdx].text : (music.current?.name ?? '——');
  const spinning = provider === 'iframe' ? true : music.playing;
  const trackLabel = music.current?.name.slice(0, 8) ?? '滴答滴';
  const currentName = provider === 'netease'
    ? (music.current?.name ?? '未播放')
    : (music.current?.name ?? '未播放');

  const summary = provider === 'iframe'
    ? (playlistId ? '歌单播放中' : '未配置歌单')
    : provider === 'local'
      ? (music.current ? (music.playing ? '播放中' : '已暂停') : '未选择音乐')
      : (music.neteaseUser
        ? `${music.neteaseUser.nickname}${music.playing ? ' · 播放中' : ''}`
        : '未登录');

  const hasControls = provider !== 'iframe'
    && (provider === 'local' ? music.tracks.length > 0 : music.neteaseTracks.length > 0);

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
            <Vinyl spinning={spinning} label={provider === 'iframe' ? '滴答滴' : trackLabel} />
            <p className="mt-3 text-lg text-slate-200">
              {provider === 'iframe' ? '网易云歌单' : currentName}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {provider === 'local'
                ? (music.playing ? '播放中 · 唱针压盘' : '已暂停 · 唱针抬起')
                : provider === 'netease'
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
              {provider === 'iframe'
                ? '外链歌单不支持逐行歌词，切「本地音乐」或「网易云账号」'
                : (lineIdx >= 0 ? `${fmtTime(music.currentTime)} / ${fmtTime(music.duration)}` : '等待歌词…')}
            </p>
          </div>
        )}

        {skin === 'bar' && (
          <div className="w-full max-w-md space-y-3 px-2">
            <div className="flex items-baseline justify-between">
              <span className="truncate text-base text-slate-200">
                {provider === 'iframe' ? '网易云歌单' : currentName}
              </span>
              <span className="shrink-0 text-sm tabular-nums text-slate-500">
                {provider !== 'iframe' ? `${fmtTime(music.currentTime)} / ${fmtTime(music.duration)}` : '进度由外链渲染'}
              </span>
            </div>
            {provider !== 'iframe' ? (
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
      {provider === 'iframe' && (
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
              打开网易云音乐网页版 → 复制歌单页网址里的数字 ID 粘贴到这里即可免登录播放；
              要看真实进度/逐行歌词/VIP 歌曲，切到「网易云账号」扫码登录。
            </p>
          )}
        </div>
      )}

      {provider === 'local' && (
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

      {provider === 'netease' && (
        <div className="space-y-2">
          {!music.neteaseUser ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/5 px-4 py-5">
              <QrCode size={22} className="text-tomato" />
              <p className="text-sm text-slate-300">用网易云音乐 APP 扫码，登录你自己的账号</p>
              {music.qr?.img ? (
                <img src={music.qr.img} alt="网易云登录二维码" className="h-40 w-40 rounded-lg bg-white p-1" />
              ) : (
                <button
                  onClick={() => void music.startQrLogin()}
                  className="rounded-lg bg-gradient-to-r from-tomato to-tomato-dark px-5 py-2.5 text-sm font-medium text-white shadow-lg transition-all hover:opacity-90 active:scale-95"
                >
                  {music.qr ? '重新获取二维码' : '生成登录二维码'}
                </button>
              )}
              {music.qr && <p className="text-xs text-slate-400">{music.qr.message}</p>}
              {music.neteaseNote && <p className="max-w-md text-center text-[11px] text-tomato">{music.neteaseNote}</p>}
              <p className="max-w-sm text-center text-[11px] leading-relaxed text-slate-500">
                登录经本地小服务完成，cookie 只存在本机浏览器（仅个人自用）。
                VIP 歌曲需你的账号本身有 VIP；版权受限的歌会提示跳过。
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5">
                <p className="truncate text-sm">👋 {music.neteaseUser.nickname} 的网易云</p>
                <button
                  onClick={music.logoutNetease}
                  className="flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:bg-white/20"
                >
                  <LogOut size={12} />
                  退出登录
                </button>
              </div>
              <select
                value=""
                onChange={e => {
                  const id = Number(e.target.value);
                  if (id) {
                    void music.openNeteasePlaylist(id);
                  }
                }}
                className="w-full rounded-lg bg-white/10 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-tomato/50"
              >
                <option value="">选择歌单打开（我的歌单）</option>
                {music.neteasePlaylists.map(p => (
                  <option key={p.id} value={p.id}>{p.name}（{p.count} 首）</option>
                ))}
              </select>
              {music.neteaseTracks.length > 0 && (
                <div className="max-h-36 space-y-0.5 overflow-y-auto">
                  {music.neteaseTracks.map((track, i) => (
                    <button
                      key={`${track.id}-${i}`}
                      onClick={() => music.neteaseSelect(i)}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        i === music.neteaseIndex ? 'bg-tomato/15 text-tomato' : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <Music2 size={13} className="shrink-0" />
                      <span className="truncate">{track.name}</span>
                      <span className="ml-auto shrink-0 truncate text-[11px] text-slate-500">{track.artist}</span>
                      {!track.free && (
                        <span className="shrink-0 rounded bg-amber-500/20 px-1 text-[10px] text-amber-300">VIP</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {music.neteaseNote && <p className="text-[11px] text-tomato">{music.neteaseNote}</p>}
            </div>
          )}
        </div>
      )}

      {/* 底部控制条（本地 + 网易云账号；外链由官方播放器自带控制） */}
      {hasControls && (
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
