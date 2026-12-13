import { useState, useEffect, useCallback } from 'react';
import { detectNewRainSegment, humanizeRain, type HourPoint } from '../utils/humanizeRain';
import { weatherCodeMap } from '../utils/weatherCodes';
import { canWebNotify, IS_ANDROID_NATIVE, notifyViaBestChannel } from '../utils/announcement';
import { cancelNativeAlarm, computeNextAlarmTrigger, scheduleNativeAlarm } from '../utils/nativeAlert';

export interface WeatherData {
  city: string;
  temperature: number;
  description: string;
  humidity: number;
  windSpeed: number;
  icon: string;
}

/** 逐小时展示行（供天气卡"当前+未来5小时"） */
export interface HourRow {
  time: number;
  clock: string;
  icon: string;
  temp: number;
  precip: number;
}

export interface WeatherCache {
  fetchedAt: number;
  city: string;
  weather: WeatherData;
  hourly: HourRow[];
  rainLine: string;
}

const HOURLY_CACHE_KEY = 'jinger.weather.cache';
const RAIN_NOTIFIED_KEY = 'jinger.rain.notified';
const FORECAST_HOURS = 6; // 当前 + 未来 5 小时

/** Open-Meteo "YYYY-MM-DDTHH:mm"（timezone=auto，本地时区无 Z）→ 毫秒 */
function parseLocalIso(iso: string): number {
  return new Date(iso).getTime();
}

function buildHourRows(times: string[], temps: number[], precs: number[], codes: number[], now: number): HourRow[] {
  const hourStart = new Date(now);
  hourStart.setMinutes(0, 0, 0);
  const from = hourStart.getTime();
  const to = from + FORECAST_HOURS * 3600_000;

  const rows: HourRow[] = [];
  for (let i = 0; i < times.length; i++) {
    const t = parseLocalIso(times[i]);
    if (t < from || t >= to) {
      continue;
    }
    const info = weatherCodeMap[codes[i]] ?? { description: '—', icon: '🌡️' };
    rows.push({
      time: t,
      clock: i === 0 || t === from ? '现在' : `${new Date(t).getHours()}时`,
      icon: info.icon,
      temp: Math.round(temps[i]),
      precip: precs[i],
    });
  }
  return rows;
}

function readCache(): WeatherCache | null {
  try {
    const raw = localStorage.getItem(HOURLY_CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as WeatherCache;
    return parsed && typeof parsed.fetchedAt === 'number' && parsed.weather ? parsed : null;
  } catch {
    return null;
  }
}

export function pushRainNotification(hourly: HourPoint[], now: number): boolean {
  // 安卓走原生系统通知（WebView 的 Web Notification 不可用），其余平台要求已授权
  if (!IS_ANDROID_NATIVE && !canWebNotify()) {
    return false;
  }

  let prev: number | null = null;
  try {
    const saved = localStorage.getItem(RAIN_NOTIFIED_KEY);
    prev = saved ? Number(saved) : null;
  } catch {
    prev = null;
  }

  const segmentStart = detectNewRainSegment(Number.isFinite(prev) ? prev : null, hourly, now);
  if (segmentStart === null) {
    return false;
  }

  const line = humanizeRain(hourly, now);
  notifyViaBestChannel('下雨提醒', line);
  try {
    localStorage.setItem(RAIN_NOTIFIED_KEY, String(segmentStart));
  } catch {
    // 去重失败只影响下次通知时机
  }
  return true;
}

export interface WeatherAlarm {
  id: string;
  hour: number;
  minute: number;
  enabled: boolean;
  triggeredToday: boolean;
}

interface GeocodingResult {
  id?: number;
  name: string;
  latitude: number;
  longitude: number;
  feature_code?: string;
  country_code?: string;
  country?: string;
  admin1?: string;
  admin2?: string;
  population?: number;
}

interface GeocodingResponse {
  results?: GeocodingResult[];
}

interface UseWeatherOptions {
  initialCity?: string;
  coordinates?: { lat: number; lon: number } | null;
  nickname?: string;
  notificationsEnabled?: boolean;
  soundEnabled?: boolean;
  /** 外部受控的闹钟状态（App 统一管理并持久化）；不传则内部自理 */
  alarms?: WeatherAlarm[];
  setAlarms?: React.Dispatch<React.SetStateAction<WeatherAlarm[]>>;
}

const chineseCityPattern = /[\u4e00-\u9fff]/;
const citySuffixPattern = /[市州盟地区县区旗]$/;
const featureCodeScore: Record<string, number> = {
  PPLC: 1000,
  PPLA: 950,
  PPLA2: 900,
  PPLA3: 860,
  PPLA4: 820,
  PPLG: 760,
  PPL: 620,
  PPLL: 580,
  AIRB: 300,
};

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return '早上好';
  }
  if (hour >= 12 && hour < 14) {
    return '中午好';
  }
  if (hour >= 14 && hour < 18) {
    return '下午好';
  }
  if (hour >= 18 && hour < 22) {
    return '晚上好';
  }
  return '夜深了';
}

function getActivitySuggestion() {
  const hour = new Date().getHours();
  if (hour >= 9 && hour < 18) {
    return '工作久了，建议站起来活动活动，喝点水，看看远处的风景';
  }
  if (hour >= 22 || hour < 6) {
    return '时间不早了，建议早点休息，保证充足的睡眠';
  }
  return '记得适当休息，保持良好的作息习惯';
}

function normalizeCityName(cityName: string) {
  return cityName.trim().replace(/\s+/g, '');
}

function buildGeocodingQueries(cityName: string) {
  // 查询词保留原始空格（如 "San Francisco"），打分时才忽略空格差异
  const trimmed = cityName.trim().replace(/\s+/g, ' ');
  const queries = [trimmed];
  const normalized = normalizeCityName(cityName);

  if (chineseCityPattern.test(normalized) && !citySuffixPattern.test(normalized)) {
    queries.push(`${normalized}市`);
  }

  return Array.from(new Set(queries));
}

async function fetchGeocodingResults(query: string): Promise<GeocodingResult[]> {
  try {
    const response = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=10&language=zh&format=json`
    );

    if (!response.ok) {
      throw new Error('获取城市坐标失败');
    }

    const data = await response.json() as GeocodingResponse;
    return data.results ?? [];
  } catch (error) {
    console.error('获取城市坐标错误:', error);
    return [];
  }
}

function scoreGeocodingCandidate(candidate: GeocodingResult, cityName: string) {
  const normalizedInput = normalizeCityName(cityName);
  const inputWithoutSuffix = normalizedInput.replace(citySuffixPattern, '');
  const candidateName = normalizeCityName(candidate.name);
  const candidateWithoutSuffix = candidateName.replace(citySuffixPattern, '');
  const admin2 = normalizeCityName(candidate.admin2 ?? '');

  let score = 0;

  if (candidate.country_code === 'CN') {
    score += 300;
  }

  if (candidateName === normalizedInput) {
    score += 500;
  }

  if (candidateWithoutSuffix === inputWithoutSuffix) {
    score += 420;
  }

  if (admin2 === normalizedInput || admin2 === inputWithoutSuffix) {
    score += 260;
  }

  if (candidate.feature_code) {
    score += featureCodeScore[candidate.feature_code] ?? 0;
  }

  if (candidate.population) {
    score += Math.min(candidate.population, 5_000_000) / 10_000;
  }

  if (candidate.feature_code === 'PPL' && !candidate.population) {
    score -= 120;
  }

  return score;
}

async function getCityCoordinates(cityName: string): Promise<{ lat: number; lon: number; name: string } | null> {
  const queries = buildGeocodingQueries(cityName);
  const results = await Promise.all(queries.map(fetchGeocodingResults));

  const mergedCandidates = results
    .flat()
    .filter(candidate => candidate.latitude && candidate.longitude)
    .filter((candidate, index, allCandidates) => {
      const key = candidate.id ?? `${candidate.name}-${candidate.latitude}-${candidate.longitude}`;
      return allCandidates.findIndex(item => (item.id ?? `${item.name}-${item.latitude}-${item.longitude}`) === key) === index;
    });

  if (mergedCandidates.length === 0) {
    return null;
  }

  const bestCandidate = mergedCandidates
    .map(candidate => ({
      candidate,
      score: scoreGeocodingCandidate(candidate, cityName),
    }))
    .sort((a, b) => b.score - a.score)[0]?.candidate;

  if (!bestCandidate) {
    return null;
  }

  return {
    lat: bestCandidate.latitude,
    lon: bestCandidate.longitude,
    name: bestCandidate.name,
  };
}

async function getWeatherData(lat: number, lon: number): Promise<WeatherData | null> {
  try {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`
    );

    if (!response.ok) {
      throw new Error('获取天气数据失败');
    }

    const data = await response.json();
    if (!data.current) {
      return null;
    }

    const current = data.current;
    const weatherCode = current.weather_code || 0;
    const weatherInfo = weatherCodeMap[weatherCode] || { description: '晴', icon: '☀️' };

    return {
      city: '',
      temperature: Math.round(current.temperature_2m),
      description: weatherInfo.description,
      humidity: current.relative_humidity_2m,
      windSpeed: Math.round(current.wind_speed_10m),
      icon: weatherInfo.icon,
    };
  } catch (error) {
    console.error('获取天气数据错误:', error);
    return null;
  }
}

/** 逐小时数据：温度/降水概率/天气码（未来 6 小时窗口） */
async function getHourlyData(lat: number, lon: number): Promise<{ rows: HourRow[]; points: HourPoint[] } | null> {
  try {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation_probability,weather_code&forecast_days=2&timezone=auto`
    );
    if (!response.ok) {
      throw new Error('获取逐小时数据失败');
    }

    const data = await response.json();
    if (!data.hourly?.time) {
      return null;
    }

    const now = Date.now();
    const times: string[] = data.hourly.time;
    const temps: number[] = data.hourly.temperature_2m ?? [];
    const precs: number[] = data.hourly.precipitation_probability ?? [];
    const codes: number[] = data.hourly.weather_code ?? [];

    const rows = buildHourRows(times, temps, precs, codes, now);
    const points: HourPoint[] = rows.map(r => ({ time: r.time, precip: r.precip }));
    return { rows, points };
  } catch (error) {
    console.error('获取逐小时天气错误:', error);
    return null;
  }
}

export function useWeather({
  initialCity = '北京',
  coordinates = null,
  nickname = '',
  notificationsEnabled = true,
  soundEnabled = true,
  alarms: externalAlarms,
  setAlarms: setExternalAlarms,
}: UseWeatherOptions = {}) {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [city, setCity] = useState(initialCity);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 闹钟状态：由 App 传入时（受控）多面板共享同一份数据；未传时组件内部自理
  const [internalAlarms, setInternalAlarms] = useState<WeatherAlarm[]>([
    { id: '1', hour: 8, minute: 0, enabled: false, triggeredToday: false },
  ]);
  const alarms = externalAlarms ?? internalAlarms;
  const setAlarms = setExternalAlarms ?? setInternalAlarms;

  const [hourlyRows, setHourlyRows] = useState<HourRow[]>([]);
  const [rainLine, setRainLine] = useState('');
  const [fromCache, setFromCache] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  const applyCache = useCallback((): boolean => {
    const cache = readCache();
    if (!cache) {
      return false;
    }
    setWeather(cache.weather);
    setHourlyRows(cache.hourly ?? []);
    setRainLine(cache.rainLine ?? '');
    setFromCache(true);
    setUpdatedAt(cache.fetchedAt);
    return true;
  }, []);

  const fetchWeather = useCallback(async (
    cityName: string,
    locationCoordinates: { lat: number; lon: number } | null = coordinates,
    displayCityName = cityName
  ) => {
    setLoading(true);
    setError(null);
    setFromCache(false);

    try {
      let coords: { lat: number; lon: number } | null = null;
      let weatherData: WeatherData | null = null;

      if (locationCoordinates) {
        coords = { lat: locationCoordinates.lat, lon: locationCoordinates.lon };
        weatherData = await getWeatherData(coords.lat, coords.lon);
      } else {
        const geo = await getCityCoordinates(cityName);
        if (!geo) {
          setError(`未找到城市“${cityName}”，请检查输入`);
          applyCache();
          setLoading(false);
          return null;
        }

        coords = { lat: geo.lat, lon: geo.lon };
        weatherData = await getWeatherData(coords.lat, coords.lon);
        if (weatherData) {
          weatherData.city = geo.name;
        }
      }

      if (!weatherData || !coords) {
        setError('获取天气数据失败，请稍后重试');
        applyCache();
        setLoading(false);
        return null;
      }

      if (locationCoordinates) {
        weatherData.city = displayCityName || '当前位置';
      }

      // 逐小时（当前 + 未来 5 小时）+ 人话提示；失败不影响当前天气展示
      const hourly = await getHourlyData(coords.lat, coords.lon);
      const points = hourly?.points ?? [];
      const line = points.length > 0 ? humanizeRain(points, Date.now()) : '';
      const fetchedAt = Date.now();

      setWeather(weatherData);
      setHourlyRows(hourly?.rows ?? []);
      setRainLine(line);
      setUpdatedAt(fetchedAt);
      setLoading(false);

      try {
        const cache: WeatherCache = {
          fetchedAt,
          city: weatherData.city,
          weather: weatherData,
          hourly: hourly?.rows ?? [],
          rainLine: line,
        };
        localStorage.setItem(HOURLY_CACHE_KEY, JSON.stringify(cache));
      } catch {
        // 存储不可用时跳过缓存
      }

      // 下雨临近通知：同一场雨只推一次
      if (points.length > 0) {
        pushRainNotification(points, Date.now());
      }

      return weatherData;
    } catch {
      setError('网络错误，请检查网络连接');
      applyCache(); // 断网降级：展示最近缓存（E-FR3-2）
      setLoading(false);
      return null;
    }
  }, [coordinates, applyCache]);

  const speakWeather = useCallback((data: WeatherData) => {
    if (!soundEnabled || !('speechSynthesis' in window)) {
      return;
    }

    const greeting = getTimeGreeting();
    const activity = getActivitySuggestion();

    let text = nickname ? `${nickname}，${greeting}！` : `${greeting}！`;
    text += `现在是${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}。${data.city}今天${data.description}，气温${data.temperature}度，湿度${data.humidity}%。${activity}。祝您有美好的一天！`;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.85;
    utterance.pitch = 0.9;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const zhVoice = voices.find(v =>
      v.lang.includes('zh') &&
      (v.name.includes('Ting') || v.name.includes('Yaoyao') || v.name.includes('Meijia') || v.name.includes('Female'))
    );

    if (zhVoice) {
      utterance.voice = zhVoice;
    }

    window.speechSynthesis.speak(utterance);
  }, [nickname, soundEnabled]);

  const addAlarm = useCallback((hour: number, minute: number) => {
    const id = Date.now().toString();
    setAlarms(prev => [...prev, { id, hour, minute, enabled: true, triggeredToday: false }]);
  }, []);

  const removeAlarm = useCallback((id: string) => {
    setAlarms(prev => prev.filter(alarm => alarm.id !== id));
  }, []);

  const toggleAlarm = useCallback((id: string) => {
    setAlarms(prev => prev.map(alarm =>
      alarm.id === id ? { ...alarm, enabled: !alarm.enabled } : alarm
    ));
  }, []);

  useEffect(() => {
    if (!notificationsEnabled) {
      return;
    }

    // 不再卡「秒===0」：后台被节流到每分钟一跳时秒数是随机的，卡整秒必漏；
    // triggeredToday 去重已保证同一分钟只触发一次
    const checkAlarms = setInterval(() => {
      const now = new Date();
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();

      alarms.forEach(alarm => {
        if (!alarm.enabled || alarm.triggeredToday) {
          return;
        }

        if (alarm.hour === currentHour && alarm.minute === currentMinute) {
          fetchWeather(city, coordinates, city).then(data => {
            if (!data) {
              return;
            }

            if (soundEnabled) {
              speakWeather(data);
            }

            notifyViaBestChannel(
              '天气闹钟',
              `${data.city}今天${data.description}，${data.temperature}°C`,
              { sound: false },
            );
          });

          setAlarms(prev => prev.map(item =>
            item.id === alarm.id ? { ...item, triggeredToday: true } : item
          ));
        }
      });

      if (currentHour === 0 && currentMinute === 0) {
        setAlarms(prev => prev.map(alarm => ({ ...alarm, triggeredToday: false })));
      }
    }, 1000);

    return () => clearInterval(checkAlarms);
  }, [alarms, city, coordinates, fetchWeather, notificationsEnabled, soundEnabled, speakWeather]);

  // 安卓原生：启用的闹钟交给系统 AlarmManager（切后台/进程被杀也准点提醒，响完原生自动续订明天）
  useEffect(() => {
    if (!IS_ANDROID_NATIVE) {
      return;
    }

    const now = Date.now();
    alarms.forEach(alarm => {
      if (alarm.enabled) {
        void scheduleNativeAlarm({
          requestId: `alarm-${alarm.id}`,
          triggerAtMs: computeNextAlarmTrigger(alarm.hour, alarm.minute, now),
          kind: 'alarm',
          title: '⏰ 滴答滴闹钟',
          body: `${alarm.hour.toString().padStart(2, '0')}:${alarm.minute.toString().padStart(2, '0')} 时间到了`,
          speak: `${nickname ? `${nickname}，` : ''}闹钟时间到了。`,
          sound: true,
          notify: true,
        });
      } else {
        void cancelNativeAlarm(`alarm-${alarm.id}`);
      }
    });
  }, [alarms, nickname]);

  return {
    weather,
    city,
    setCity,
    loading,
    error,
    alarms,
    hourlyRows,
    rainLine,
    fromCache,
    updatedAt,
    fetchWeather,
    addAlarm,
    removeAlarm,
    toggleAlarm,
    speakWeather,
  };
}
