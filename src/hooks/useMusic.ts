import { useCallback, useEffect, useRef, useState } from 'react';
import { parseLrc, type LyricLine } from '../utils/lrc';

// FR-7 音乐区：provider（iframe 歌单 / 本地文件 / 网易云账号完整版）+ 皮肤状态 + 播放控制。
// 本地与网易云共用模块级 <audio> 单例——换皮肤/换 provider 不销毁播放载体，切皮肤不打断播放。
// 网易云完整版经本地服务 server/index.js（127.0.0.1:3900，仅本机自用）。

export type MusicProvider = 'iframe' | 'local' | 'netease';
export type MusicSkin = 'bar' | 'lyric' | 'vinyl';

export interface MusicSettings {
  provider: MusicProvider;
  skin: MusicSkin;
  playlistId: string;
  volume: number;
}

export interface Track {
  name: string;
  url: string;
  lyrics: LyricLine[];
}

export interface NeteaseTrack {
  id: number;
  name: string;
  artist: string;
  free: boolean;
}

export interface NeteaseUser {
  userId: number;
  nickname: string;
  avatarUrl: string | null;
}

const SETTINGS_KEY = 'jinger.music';
const NETEASE_COOKIE_KEY = 'jinger.netease.cookie';
const NETEASE_USER_KEY = 'jinger.netease.user';
const NETEASE_API_BASE_KEY = 'jinger.netease.apiBase';
const DEFAULT_API_BASE = 'http://127.0.0.1:3900';

/** 网易云本地服务地址：桌面默认本机 3900；平板等外设填 PC 的局域网地址（设置抽屉可改） */
function apiBase(): string {
  try {
    return localStorage.getItem(NETEASE_API_BASE_KEY) || DEFAULT_API_BASE;
  } catch {
    return DEFAULT_API_BASE;
  }
}

const DEFAULT_SETTINGS: MusicSettings = {
  provider: 'iframe',
  skin: 'vinyl',
  playlistId: '',
  volume: 0.8,
};

function loadSettings(): MusicSettings {
  if (typeof window === 'undefined') {
    return DEFAULT_SETTINGS;
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<MusicSettings> | null;
    if (!parsed) {
      return DEFAULT_SETTINGS;
    }
    return {
      provider: parsed.provider === 'local' || parsed.provider === 'netease' ? parsed.provider : 'iframe',
      skin: parsed.skin === 'bar' || parsed.skin === 'lyric' || parsed.skin === 'vinyl' ? parsed.skin : 'vinyl',
      playlistId: typeof parsed.playlistId === 'string' ? parsed.playlistId : '',
      volume: typeof parsed.volume === 'number' ? Math.min(1, Math.max(0, parsed.volume)) : 0.8,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

// ── 全局单例 audio（模块级，非 hook 状态）──
let audioEl: HTMLAudioElement | null = null;
function getAudio(): HTMLAudioElement {
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.preload = 'auto';
  }
  return audioEl;
}

/** 文件名去掉扩展名，用于 audio↔lrc 配对 */
function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim();
}

async function napi<T>(path: string, cookie?: string): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, { headers: cookie ? { 'x-napi-cookie': cookie } : {} });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `本地服务返回 ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function loadNeteaseCookie(): { cookie: string; user: NeteaseUser | null } {
  if (typeof window === 'undefined') {
    return { cookie: '', user: null };
  }
  try {
    const cookie = localStorage.getItem(NETEASE_COOKIE_KEY) ?? '';
    const user = JSON.parse(localStorage.getItem(NETEASE_USER_KEY) ?? 'null') as NeteaseUser | null;
    return { cookie, user: user && user.userId ? user : null };
  } catch {
    return { cookie: '', user: null };
  }
}

export function useMusic() {
  const [settings, setSettings] = useState<MusicSettings>(() => loadSettings());
  const [tracks, setTracks] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(getAudio());

  // ── 网易云账号完整版状态 ──
  const [neteaseCookie, setNeteaseCookie] = useState(() => loadNeteaseCookie().cookie);
  const [neteaseUser, setNeteaseUser] = useState<NeteaseUser | null>(() => loadNeteaseCookie().user);
  const [neteasePlaylists, setNeteasePlaylists] = useState<Array<{ id: number; name: string; count: number; cover: string }>>([]);
  const [neteaseTracks, setNeteaseTracks] = useState<NeteaseTrack[]>([]);
  const [neteaseIndex, setNeteaseIndex] = useState(-1);
  const [neteaseLyrics, setNeteaseLyrics] = useState<LyricLine[]>([]);
  const [neteaseNote, setNeteaseNote] = useState(''); // 登录提示/播放失败原因
  const [qr, setQr] = useState<{ img: string | null; message: string } | null>(null);
  const qrTimerRef = useRef<number | null>(null);
  const neteaseCookieRef = useRef(loadNeteaseCookie().cookie);
  useEffect(() => {
    neteaseCookieRef.current = neteaseCookie;
  }, [neteaseCookie]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // 存储不可用时保持内存态
    }
  }, [settings]);

  useEffect(() => {
    audioRef.current.volume = settings.volume;
  }, [settings.volume]);

  // 音频事件 → 状态同步
  useEffect(() => {
    const audio = audioRef.current;
    const onTime = () => setCurrentTime(audio.currentTime);
    const onMeta = () => setDuration(audio.duration || 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, []);

  // refs 同步（ended/next 处理器读取最新曲目数）
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  useEffect(() => {
    neteaseCountRef.current = neteaseTracks.length;
  }, [neteaseTracks]);

  // 歌曲结束自动下一首（按当前 provider）
  useEffect(() => {
    const audio = audioRef.current;
    const onEnded = () => {
      if (settings.provider === 'netease') {
        setNeteaseIndex(prev => (neteaseCountRef.current > 0 ? (prev + 1) % neteaseCountRef.current : -1));
        return;
      }
      setIndex(prev => (prev + 1 < tracks.length ? prev + 1 : -1));
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [settings.provider, tracks.length]);

  // 换 provider 一律先停声源（切换后由对应选中逻辑重新起播）
  useEffect(() => {
    audioRef.current.pause();
  }, [settings.provider]);

  // index 变化 → 本地换曲播放
  useEffect(() => {
    const audio = audioRef.current;
    if (settings.provider === 'netease') {
      return;
    }
    if (index < 0 || index >= tracks.length) {
      audio.pause();
      audio.removeAttribute('src');
      setCurrentTime(0);
      setDuration(0);
      return;
    }
    audio.src = tracks[index].url;
    audio.play().catch(() => setPlaying(false));
  }, [index, tracks, settings.provider]);

  const update = useCallback((patch: Partial<MusicSettings>) => {
    setSettings(prev => ({ ...prev, ...patch }));
  }, []);

  /** 选择本地音乐文件（可多选，附带同名 .lrc 会自动配对） */
  const loadFiles = useCallback(async (files: FileList | File[]) => {
    const all = Array.from(files);
    const audioFiles = all.filter(f => /\.(mp3|flac|m4a|wav|ogg|aac)$/i.test(f.name));
    const lrcMap = new Map<string, string>();
    for (const f of all.filter(f => /\.lrc$/i.test(f.name))) {
      lrcMap.set(baseName(f.name), await f.text());
    }

    const loaded: Track[] = audioFiles.map(f => ({
      name: baseName(f.name),
      url: URL.createObjectURL(f),
      lyrics: lrcMap.has(baseName(f.name)) ? parseLrc(lrcMap.get(baseName(f.name))!) : [],
    }));
    if (loaded.length === 0) {
      return;
    }
    // 释放上一批 objectURL，避免换歌单累积 blob 内存
    setIndex(-1); // 先停播并卸载旧 src，再回收
    audioRef.current.removeAttribute('src');
    tracksRef.current.forEach(t => URL.revokeObjectURL(t.url));
    setTracks(loaded);
    setIndex(0);
  }, []);

  const playIndex = useCallback((i: number) => {
    setIndex(prev => (i === prev ? prev : i));
    // 同曲再点 = 播放/暂停切换
    if (i === index) {
      const audio = audioRef.current;
      if (audio.paused) {
        audio.play().catch(() => undefined);
      } else {
        audio.pause();
      }
    }
  }, [index]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (settings.provider === 'netease') {
      if (neteaseIndex < 0 && neteaseTracks.length > 0) {
        setNeteaseIndex(0);
        return;
      }
      if (audio.paused) {
        audio.play().catch(() => undefined);
      } else {
        audio.pause();
      }
      return;
    }
    if (index < 0 && tracks.length > 0) {
      setIndex(0);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [settings.provider, index, neteaseIndex, neteaseTracks.length, tracks.length]);

  /** 直接暂停本地/网易云声源（切换到 iframe 源时用，防止两路声音叠加） */
  const pauseLocal = useCallback(() => {
    audioRef.current.pause();
  }, []);

  const next = useCallback(() => {
    if (settings.provider === 'netease') {
      setNeteaseIndex(prev => (neteaseCountRef.current > 0 ? (prev + 1) % neteaseCountRef.current : prev));
      return;
    }
    setIndex(prev => (tracks.length > 0 ? (prev + 1) % tracks.length : prev));
  }, [settings.provider, tracks.length]);

  const prev = useCallback(() => {
    if (settings.provider === 'netease') {
      setNeteaseIndex(prev => (neteaseCountRef.current > 0 ? (prev - 1 + neteaseCountRef.current) % neteaseCountRef.current : prev));
      return;
    }
    setIndex(prev => (tracks.length > 0 ? (prev - 1 + tracks.length) % tracks.length : prev));
  }, [settings.provider, tracks.length]);

  const seek = useCallback((t: number) => {
    const audio = audioRef.current;
    if (Number.isFinite(audio.duration)) {
      audio.currentTime = t;
      setCurrentTime(t);
    }
  }, []);

  // ── 网易云账号完整版 ──

  const persistNetease = useCallback((cookie: string, user: NeteaseUser | null) => {
    setNeteaseCookie(cookie);
    setNeteaseUser(user);
    try {
      if (cookie) {
        localStorage.setItem(NETEASE_COOKIE_KEY, cookie);
      } else {
        localStorage.removeItem(NETEASE_COOKIE_KEY);
      }
      if (user) {
        localStorage.setItem(NETEASE_USER_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(NETEASE_USER_KEY);
      }
    } catch {
      // 存储不可用时保持内存态
    }
  }, []);

  const loadNeteasePlaylists = useCallback(async (cookie: string, uid: number) => {
    try {
      const r = await napi<{ playlists: Array<{ id: number; name: string; count: number; cover: string }> }>(
        `/api/playlists?uid=${uid}`, cookie,
      );
      setNeteasePlaylists(r.playlists);
    } catch (e) {
      setNeteaseNote(`歌单加载失败：${(e as Error).message}（本地服务未启动？双击 启动工作台.bat）`);
    }
  }, []);

  // 启动时校验已存 cookie
  useEffect(() => {
    const saved = loadNeteaseCookie();
    if (!saved.cookie) {
      return;
    }
    void (async () => {
      try {
        const r = await napi<{ loggedin: boolean; userId: number; nickname: string; avatarUrl: string | null }>(
          '/api/account', saved.cookie,
        );
        if (r.loggedin) {
          const user = { userId: r.userId, nickname: r.nickname, avatarUrl: r.avatarUrl };
          persistNetease(saved.cookie, user);
          void loadNeteasePlaylists(saved.cookie, r.userId);
        } else {
          persistNetease('', null); // cookie 失效
          setNeteaseNote('登录已过期，请重新扫码');
        }
      } catch {
        setNeteaseNote('本地服务未启动（双击 启动工作台.bat 会一并启动）');
      }
    })();
  }, [persistNetease, loadNeteasePlaylists]);

  const stopQrPoll = useCallback(() => {
    if (qrTimerRef.current !== null) {
      window.clearInterval(qrTimerRef.current);
      qrTimerRef.current = null;
    }
  }, []);

  /** 扫码登录：取 unikey → 出二维码图 → 轮询状态；803 成功即存 cookie 拉歌单 */
  const startQrLogin = useCallback(async () => {
    stopQrPoll();
    setNeteaseNote('');
    setQr({ img: null, message: '正在获取二维码…' });
    try {
      const { key } = await napi<{ key: string }>('/api/qr/key');
      const img = await napi<{ qrimg: string | null }>(`/api/qr/img?key=${encodeURIComponent(key)}`);
      setQr({ img: img.qrimg, message: '请用网易云音乐 APP 扫码' });

      const poll = async () => {
        const r = await napi<{ code: number; message: string; cookie: string }>(
          `/api/qr/check?key=${encodeURIComponent(key)}`,
          neteaseCookieRef.current || undefined,
        );
        if (r.code === 800) {
          stopQrPoll();
          setQr(prev => (prev ? { ...prev, message: '二维码已过期，请重新获取' } : prev));
          return;
        }
        setQr(prev => (prev ? {
          ...prev,
          message: r.code === 802 ? '已扫描，请在手机上确认登录'
            : r.code === 803 ? '登录成功！' : '请用网易云音乐 APP 扫码',
        } : prev));
        if (r.code === 803) {
          const cookie = r.cookie;
          stopQrPoll();
          const acc = await napi<{ userId: number; nickname: string; avatarUrl: string | null }>('/api/account', cookie);
          const user = { userId: acc.userId, nickname: acc.nickname, avatarUrl: acc.avatarUrl };
          persistNetease(cookie, user);
          neteaseCookieRef.current = cookie;
          setNeteaseNote('');
          void loadNeteasePlaylists(cookie, acc.userId);
        }
      };
      qrTimerRef.current = window.setInterval(() => void poll(), 2000);
    } catch (e) {
      setQr(null);
      setNeteaseNote(`扫码初始化失败：${(e as Error).message}（本地服务未启动？双击 启动工作台.bat）`);
    }
  }, [loadNeteasePlaylists, persistNetease, stopQrPoll]);

  const logoutNetease = useCallback(() => {
    stopQrPoll();
    setQr(null);
    setNeteaseTracks([]);
    setNeteaseIndex(-1);
    setNeteaseLyrics([]);
    setNeteasePlaylists([]);
    neteaseCookieRef.current = '';
    audioRef.current.pause();
    audioRef.current.removeAttribute('src');
    persistNetease('', null);
  }, [persistNetease, stopQrPoll]);

  const openNeteasePlaylist = useCallback(async (id: number) => {
    try {
      setNeteaseNote('载入歌单…');
      const r = await napi<{ tracks: NeteaseTrack[] }>(`/api/playlist/tracks?id=${id}`, neteaseCookie);
      setNeteaseTracks(r.tracks);
      setNeteaseIndex(-1);
      setNeteaseNote(r.tracks.length > 0 ? '' : '歌单是空的');
    } catch (e) {
      setNeteaseNote(`歌单曲目加载失败：${(e as Error).message}`);
    }
  }, [neteaseCookie]);

  // 网易云选曲：取播放地址 + 歌词
  useEffect(() => {
    if (settings.provider !== 'netease' || neteaseIndex < 0 || neteaseIndex >= neteaseTracks.length) {
      return;
    }
    const track = neteaseTracks[neteaseIndex];
    let cancelled = false;
    void (async () => {
      try {
        setNeteaseLyrics([]);
        setCurrentTime(0);
        setDuration(0);
        const { url } = await napi<{ url: string | null }>(
          `/api/song/url?id=${track.id}`, neteaseCookie,
        );
        if (cancelled) {
          return;
        }
        if (!url) {
          setNeteaseNote(`「${track.name}」需要 VIP 或版权受限，已跳过播放（可切下一首）`);
          return;
        }
        setNeteaseNote('');
        audioRef.current.src = url;
        audioRef.current.play().catch(() => setPlaying(false));
        const { lrc } = await napi<{ lrc: string }>(`/api/lyric?id=${track.id}`, neteaseCookie);
        if (!cancelled) {
          setNeteaseLyrics(parseLrc(lrc));
        }
      } catch (e) {
        if (!cancelled) {
          setNeteaseNote(`播放失败：${(e as Error).message}`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [neteaseIndex, neteaseTracks, settings.provider, neteaseCookie]);

  const current = provider_current(settings.provider, tracks, index, neteaseTracks, neteaseIndex);

  return {
    settings, update,
    tracks, index, current,
    playing, currentTime, duration,
    loadFiles, playIndex, toggle, pauseLocal, next, prev, seek,
    // 网易云完整版
    neteaseUser, neteasePlaylists, neteaseTracks, neteaseIndex, neteaseLyrics, neteaseNote, qr,
    startQrLogin, logoutNetease, openNeteasePlaylist,
    neteaseSelect: setNeteaseIndex,
    neteaseClearNote: () => setNeteaseNote(''),
  };
}

// 本地 tracks 的引用透传给 ended 处理器用（避免闭包数组）
const tracksRef: { current: Track[] } = { current: [] };
// 网易云曲目数透传（ended/next 用）
const neteaseCountRef: { current: number } = { current: 0 };

function provider_current(
  provider: MusicProvider,
  localTracks: Track[],
  localIndex: number,
  neteaseTracks: NeteaseTrack[],
  neteaseIndex: number,
): { name: string; lyrics: LyricLine[] } | null {
  if (provider === 'netease') {
    const t = neteaseIndex >= 0 && neteaseIndex < neteaseTracks.length ? neteaseTracks[neteaseIndex] : null;
    return t ? { name: `${t.name} - ${t.artist}`, lyrics: [] } : null;
  }
  return localIndex >= 0 && localIndex < localTracks.length ? localTracks[localIndex] : null;
}
