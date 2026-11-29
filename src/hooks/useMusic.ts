import { useCallback, useEffect, useRef, useState } from 'react';
import { parseLrc, type LyricLine } from '../utils/lrc';

// FR-7 音乐区：provider（iframe 歌单 / 本地文件）+ 皮肤状态 + 播放控制。
// 本地播放用全局单例 <audio>——换皮肤/重渲染不销毁播放载体，切皮肤不打断播放。

export type MusicProvider = 'iframe' | 'local';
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

const SETTINGS_KEY = 'jinger.music';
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
      provider: parsed.provider === 'local' ? 'local' : 'iframe',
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

export function useMusic() {
  const [settings, setSettings] = useState<MusicSettings>(() => loadSettings());
  const [tracks, setTracks] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(getAudio());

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

  // 歌曲结束自动下一首
  useEffect(() => {
    const audio = audioRef.current;
    const onEnded = () => setIndex(prev => {
      const next = prev + 1 < tracks.length ? prev + 1 : -1; // 播完回到未选中
      return next;
    });
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [tracks.length]);

  // index 变化 → 换曲播放
  useEffect(() => {
    const audio = audioRef.current;
    if (index < 0 || index >= tracks.length) {
      audio.pause();
      audio.removeAttribute('src');
      setCurrentTime(0);
      setDuration(0);
      return;
    }
    audio.src = tracks[index].url;
    audio.play().catch(() => setPlaying(false));
  }, [index, tracks]);

  const update = useCallback((patch: Partial<MusicSettings>) => {
    setSettings(prev => ({ ...prev, ...patch }));
  }, []);

  const tracksRef = useRef<Track[]>([]);
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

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
    // 释放上一批 objectURL，避免换歌单累积 blob 内存（review I-3）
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
    if (index < 0 && tracks.length > 0) {
      setIndex(0);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [index, tracks.length]);

  /** 直接暂停本地声源（切换到 iframe 源时用，防止两路声音叠加，review I-4） */
  const pauseLocal = useCallback(() => {
    audioRef.current.pause();
  }, []);

  const next = useCallback(() => {
    setIndex(prev => (tracks.length > 0 ? (prev + 1) % tracks.length : prev));
  }, [tracks.length]);

  const prev = useCallback(() => {
    setIndex(prev => (tracks.length > 0 ? (prev - 1 + tracks.length) % tracks.length : prev));
  }, [tracks.length]);

  const seek = useCallback((t: number) => {
    const audio = audioRef.current;
    if (Number.isFinite(audio.duration)) {
      audio.currentTime = t;
      setCurrentTime(t);
    }
  }, []);

  const current = index >= 0 && index < tracks.length ? tracks[index] : null;
  return {
    settings, update,
    tracks, index, current,
    playing, currentTime, duration,
    loadFiles, playIndex, toggle, pauseLocal, next, prev, seek,
  };
}
