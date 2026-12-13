import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { reverseGeocodeWithAmap } from '../utils/amapGeocode';

// 定位不可用（未授权/被代理污染/服务失败）时的兜底城市，带坐标可直接查天气
const DEFAULT_CITY = '镇江';
const DEFAULT_COORDINATES: LocationCoordinates = { lat: 32.19, lon: 119.43 };
const MANUAL_CITY_KEY = 'alarm-clock-manual-city';

function loadManualCity(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return localStorage.getItem(MANUAL_CITY_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

function saveManualCity(city: string | null) {
  try {
    if (city) {
      localStorage.setItem(MANUAL_CITY_KEY, city);
    } else {
      localStorage.removeItem(MANUAL_CITY_KEY);
    }
  } catch {
    // localStorage 不可用时忽略，手动城市仅本次会话生效
  }
}

type LocationPermission =
  | 'prompt'
  | 'granted'
  | 'denied'
  | 'restricted'
  | 'services-disabled'
  | 'unsupported';

type LocationSource = 'system' | 'ip' | 'manual' | 'default';

export interface LocationCoordinates {
  lat: number;
  lon: number;
  accuracy?: number;
}

interface LocationData {
  city: string;
  coordinates: LocationCoordinates | null;
  loading: boolean;
  error: string | null;
  permission: LocationPermission;
  source: LocationSource;
}

interface SystemLocationResult {
  city: string | null;
  permission: LocationPermission;
  coordinates: LocationCoordinates | null;
  error: string | null;
}

interface NativeLocationResult {
  status: string;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  error?: string | null;
}

interface IpCityResult {
  city: string;
  coordinates: LocationCoordinates | null;
  countryCode: string | null;
}

// 坐标 → 城市名（逆地理编码）：系统定位只给经纬度，用免费客户端接口反查真实城市
async function reverseGeocodeCity(lat: number, lon: number): Promise<string | null> {
  try {
    const response = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=zh`,
    );
    if (!response.ok) {
      return null;
    }
    const data = (await response.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
    };
    return data.city || data.locality || data.principalSubdivision || null;
  } catch {
    return null;
  }
}

// IP 定位接口统一取文本：Tauri 环境走 Rust 通道（tauri-plugin-http，绕过 CORS 与部分 DNS 限制），
// 浏览器/dev 环境走原生 fetch；charset 指定时按字节解码（pconline 返回 GBK）
async function httpGetText(url: string, ms = 6000, charset?: 'utf-8' | 'gbk'): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const tauri = isTauri();
    const init = { signal: controller.signal, headers: { Accept: 'application/json' } };
    const res = tauri ? await import('@tauri-apps/plugin-http').then(m => m.fetch(url, init)) : await fetch(url, init);
    clearTimeout(timer);
    if (!res.ok) {
      return null;
    }
    if (charset) {
      const buf = await res.arrayBuffer();
      return new TextDecoder(charset).decode(buf);
    }
    return await res.text();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

// 主源：pconline IP 接口（国内 CDN 无污染，返回 GBK 编码 JSON）
// {ip, pro:"江苏省", city:"苏州市"|""(err:nocity=省级运营商IP), addr}
async function getCityByPconline(): Promise<IpCityResult | null> {
  try {
    // Tauri 走 Rust plugin-http，用 http 明文避免部分安卓网络对 pconline https 握手干扰；浏览器仍走 https
    const url = isTauri()
      ? 'http://whois.pconline.com.cn/ipJson.jsp?json=true'
      : 'https://whois.pconline.com.cn/ipJson.jsp?json=true';
    const text = await httpGetText(url, 6000, 'gbk');
    if (!text) {
      return null;
    }
    const data = JSON.parse(text) as {
      ip?: string;
      pro?: string;
      city?: string;
      addr?: string;
      err?: string;
    };
    if (!data.ip) {
      return null;
    }

    const city = data.city || (data.pro ? data.pro.replace(/省$/, '') : '');
    const coordinates = await reverseGeocodeCityByOpenMeteo(city || data.pro || '');
    return {
      city: city || data.pro || '',
      coordinates,
      countryCode: 'CN',
    };
  } catch {
    return null;
  }
}

// 地名 → 坐标（Open-Meteo 地理编码，免费无 Key；供天气查询使用）
async function reverseGeocodeCityByOpenMeteo(name: string): Promise<LocationCoordinates | null> {
  try {
    const res = await fetchWithTimeout(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=zh&format=json`,
    );
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as { results?: Array<{ latitude: number; longitude: number }> };
    const hit = data.results?.[0];
    return hit ? { lat: hit.latitude, lon: hit.longitude } : null;
  } catch {
    return null;
  }
}

async function getCityByIP(): Promise<IpCityResult | null> {
  // 主源：whois.pconline.com.cn（国内 CDN，pad/受限 DNS 网络下唯一稳定可达；GBK 编码）
  const pconline = await getCityByPconline();
  if (pconline) {
    return pconline;
  }

  // 备源1：ip.useragentinfo.com（中国网络友好，城市中文直出）
  const uaInfo = await getCityByUseragentinfo();
  if (uaInfo) {
    return uaInfo;
  }

  // 备源2：ipwho.is（坐标+城市+国家码；海外源，部分国内 DNS 会被污染）
  const primary = await getCityByIpwho();
  if (primary) {
    return primary;
  }

  // 备源3：api.ip.sb/geoip（坐标+国家码；城市为英文 → 反查中文城市名）
  const ipSb = await getCityByIpSb();
  if (ipSb) {
    if (ipSb.coordinates) {
      const zh = await reverseGeocodeCity(ipSb.coordinates.lat, ipSb.coordinates.lon);
      if (zh) {
        return { ...ipSb, city: zh };
      }
    }
    return ipSb;
  }

  return null;
}

function fetchWithTimeout(url: string, ms = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } }).finally(
    () => clearTimeout(timer),
  );
}

async function getCityByIpwho(): Promise<IpCityResult | null> {
  try {
    const response = await fetchWithTimeout('https://ipwho.is/');

    if (!response.ok) {
      throw new Error('Failed to get location');
    }

    const data = await response.json() as {
      success?: boolean;
      city?: string;
      latitude?: number;
      longitude?: number;
      country_code?: string;
    };

    if (!data.success || !data.city) {
      return null;
    }

    const coordinates = typeof data.latitude === 'number' && typeof data.longitude === 'number'
      ? { lat: data.latitude, lon: data.longitude }
      : null;

    return {
      city: cityMap[data.city] || data.city,
      coordinates,
      countryCode: data.country_code ?? null,
    };
  } catch {
    return null;
  }
}

// 备源1：国内接口（浏览器自带 UA 才放行；返回英文城市+坐标 → 反查中文城市名）
async function getCityByUseragentinfo(): Promise<IpCityResult | null> {
  try {
    const response = await fetchWithTimeout('https://ip.useragentinfo.com/json');
    if (!response.ok) {
      return null;
    }
    const data = await response.json() as {
      city?: string;
      latitude?: number;
      longitude?: number;
    };
    const coordinates = typeof data.latitude === 'number' && typeof data.longitude === 'number'
      ? { lat: data.latitude, lon: data.longitude }
      : null;
    if (!coordinates) {
      return null;
    }
    const zh = await reverseGeocodeCity(coordinates.lat, coordinates.lon);
    return {
      city: zh || (data.city ? cityMap[data.city] || data.city : ''),
      coordinates,
      countryCode: 'CN',
    };
  } catch {
    return null;
  }
}

// 备源2：ip.sb geoip（坐标 + 国家码）
async function getCityByIpSb(): Promise<IpCityResult | null> {
  try {
    const response = await fetchWithTimeout('https://api.ip.sb/geoip');
    if (!response.ok) {
      return null;
    }
    const data = await response.json() as {
      country_code?: string;
      city?: string;
      latitude?: number;
      longitude?: number;
    };
    if (data.country_code !== 'CN') {
      return null;
    }
    const coordinates = typeof data.latitude === 'number' && typeof data.longitude === 'number'
      ? { lat: data.latitude, lon: data.longitude }
      : null;
    return {
      city: data.city ? cityMap[data.city] || data.city : '',
      coordinates,
      countryCode: data.country_code ?? null,
    };
  } catch {
    return null;
  }
}

// IP 服务返回英文城市名，这里映射常用的中国城市
const cityMap: Record<string, string> = {
  Beijing: '北京',
  Shanghai: '上海',
  Guangzhou: '广州',
  Shenzhen: '深圳',
  Hangzhou: '杭州',
  Nanjing: '南京',
  Chengdu: '成都',
  Wuhan: '武汉',
  "Xi'an": '西安',
  Chongqing: '重庆',
  Tianjin: '天津',
  Suzhou: '苏州',
  Wuxi: '无锡',
  Ningbo: '宁波',
  Qingdao: '青岛',
  Dalian: '大连',
  Shenyang: '沈阳',
  Jinan: '济南',
  Harbin: '哈尔滨',
  Changchun: '长春',
  Zhengzhou: '郑州',
  Changsha: '长沙',
  Fuzhou: '福州',
  Xiamen: '厦门',
  Kunming: '昆明',
  Guiyang: '贵阳',
  Nanning: '南宁',
  Haikou: '海口',
  Lanzhou: '兰州',
  Yinchuan: '银川',
  Xining: '西宁',
  Urumqi: '乌鲁木齐',
  Lhasa: '拉萨',
  Hohhot: '呼和浩特',
  Taiyuan: '太原',
  Shijiazhuang: '石家庄',
  Hefei: '合肥',
  Nanchang: '南昌',
};

function mapNativePermission(status: string): LocationPermission {
  switch (status) {
    case 'granted':
      return 'granted';
    case 'denied':
      return 'denied';
    case 'restricted':
      return 'restricted';
    case 'services-disabled':
      return 'services-disabled';
    case 'prompt':
      return 'prompt';
    default:
      return 'unsupported';
  }
}

async function getSystemLocation(): Promise<SystemLocationResult> {
  if (isTauri()) {
    let nativeFailed = false;
    try {
      const result = await invoke<NativeLocationResult>('request_system_location');
      const permission = mapNativePermission(result.status);

      if (permission !== 'granted' || result.latitude == null || result.longitude == null) {
        // 原生命令存在但不可用（拒绝授权/无坐标）→ 也落到 WebView 定位再试一次
        nativeFailed = true;
      } else {
        return {
          city: result.city ?? null,
          permission: 'granted',
          coordinates: {
            lat: result.latitude,
            lon: result.longitude,
            accuracy: result.accuracy ?? undefined,
          },
          error: null,
        };
      }
    } catch {
      // 安卓等平台没有原生定位命令 → 落到 WebView 定位（配合清单定位权限可用）
      nativeFailed = true;
    }

    if (nativeFailed) {
      const webviewResult = await getWebviewLocation();
      if (webviewResult.coordinates) {
        return webviewResult;
      }
      return {
        city: null,
        permission: 'unsupported',
        coordinates: null,
        error: webviewResult.error ?? '系统定位不可用',
      };
    }
  }

  // 非 Tauri（浏览器/WebView 环境）：直接走浏览器定位
  return getWebviewLocation();
}

// WebView/浏览器定位（Tauri 原生命令不可用时统一走这里；硬超时防挂起）
async function getWebviewLocation(): Promise<SystemLocationResult> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return {
      city: null,
      permission: 'unsupported',
      coordinates: null,
      error: '当前环境不支持系统定位',
    };
  }

  const geolocationPromise = new Promise<SystemLocationResult>(resolve => {
    navigator.geolocation.getCurrentPosition(
      position => {
        resolve({
          city: null,
          permission: 'granted',
          coordinates: {
            lat: position.coords.latitude,
            lon: position.coords.longitude,
            accuracy: position.coords.accuracy,
          },
          error: null,
        });
      },
      error => {
        resolve({
          city: null,
          permission: error.code === error.PERMISSION_DENIED ? 'denied' : 'unsupported',
          coordinates: null,
          error: error.message || '系统定位失败',
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  });

  // 部分环境授权弹窗未决时 timeout 不生效，会无限挂起，加硬超时强制降级
  const hardTimeout = new Promise<SystemLocationResult>(resolve => {
    window.setTimeout(() => resolve({
      city: null,
      permission: 'unsupported',
      coordinates: null,
      error: '系统定位超时，改用 IP 定位',
    }), 12000);
  });

  return Promise.race([geolocationPromise, hardTimeout]);
}

function getPermissionMessage(permission: LocationPermission, fallbackError: string | null) {
  if (permission === 'denied') {
    return '未授予系统定位权限，当前使用 IP 城市定位';
  }

  if (permission === 'restricted') {
    return '系统限制了定位访问，当前使用 IP 城市定位';
  }

  if (permission === 'services-disabled') {
    return '系统定位服务已关闭，当前使用 IP 城市定位';
  }

  return fallbackError;
}

export interface UseLocationOptions {
  amapKey?: string;
  amapSecurityCode?: string;
}

export function useLocation(options: UseLocationOptions = {}) {
  const manualCity = loadManualCity();
  const [location, setLocation] = useState<LocationData>({
    city: manualCity ?? DEFAULT_CITY,
    coordinates: manualCity ? null : DEFAULT_COORDINATES,
    loading: !manualCity,
    error: null,
    permission: 'prompt',
    source: manualCity ? 'manual' : 'default',
  });
  const requestIdRef = useRef(0);
  const amapRef = useRef({
    amapKey: options.amapKey ?? '',
    amapSecurityCode: options.amapSecurityCode ?? '',
  });
  amapRef.current = {
    amapKey: options.amapKey ?? '',
    amapSecurityCode: options.amapSecurityCode ?? '',
  };

  const updateCity = useCallback((city: string) => {
    const trimmed = city.trim().slice(0, 30);
    if (!trimmed) {
      return;
    }

    saveManualCity(trimmed);
    requestIdRef.current += 1;
    setLocation(prev => ({
      ...prev,
      city: trimmed,
      coordinates: null,
      loading: false,
      error: null,
      source: 'manual',
    }));
  }, []);

  const refreshLocation = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    // 手动指定城市视为放弃自动定位
    saveManualCity(null);

    setLocation(prev => ({
      ...prev,
      loading: true,
      error: null,
      source: prev.source === 'manual' ? 'default' : prev.source,
    }));

    const [systemLocation, ipResult] = await Promise.all([
      getSystemLocation(),
      getCityByIP(),
    ]);

    if (requestId !== requestIdRef.current) {
      return;
    }

    const ipCity = ipResult?.city ?? null;
    // IP 定位走网络出口，代理环境下可能返回境外城市视为"未获取到正确地址"
    const ipCityTrusted = ipResult?.countryCode === 'CN';

    if (systemLocation.coordinates) {
      // 系统定位只给经纬度 → 反查真实城市名：
      // 1. 已填高德 Key → 优先走高德逆地理（兼容 Web端 JS API 与 Web服务 Key）
      // 2. BigDataCloud（海外免费）
      // 3. Rust ip_city（http 直连 pconline 原始 GBK 字节）→ plugin-http pconline → IP 城市 → "当前位置"
      let city = systemLocation.city;
      let amapError: string | null = null;
      const { amapKey, amapSecurityCode } = amapRef.current;

      if (!city && amapKey.trim()) {
        const amapRes = await reverseGeocodeWithAmap(
          systemLocation.coordinates.lat,
          systemLocation.coordinates.lon,
          amapKey,
          amapSecurityCode,
          httpGetText,
        );
        city = amapRes.city;
        amapError = amapRes.error;
      }

      if (!city) {
        city = await reverseGeocodeCity(
          systemLocation.coordinates.lat,
          systemLocation.coordinates.lon,
        );
      }
      if (!city && isTauri()) {
        // pad/APK：Rust 命令直连国内接口返回原始 GBK 字节（无 CORS/TLS 干扰/乱码问题）
        try {
          const rawBytes = await invoke<number[]>('ip_city');
          const raw = new TextDecoder('gbk').decode(new Uint8Array(rawBytes));
          const data = JSON.parse(raw) as { city?: string; pro?: string };
          city = data.city || (data.pro ? data.pro.replace(/省$/, '') : '') || null;
        } catch {
          // 继续后面的降级
        }
      }
      if (!city) {
        const pcon = await getCityByPconline();
        if (pcon?.city) {
          city = pcon.city;
        }
      }
      if (requestId !== requestIdRef.current) {
        return;
      }
      const resolvedCity = city ?? (ipCityTrusted ? ipCity : null);
      setLocation({
        city: resolvedCity ?? '当前位置',
        coordinates: systemLocation.coordinates,
        loading: false,
        error: resolvedCity ? null : amapError,
        permission: 'granted',
        source: 'system',
      });
      return;
    }

    setLocation(prev => {
      if (prev.source === 'manual') {
        return {
          ...prev,
          loading: false,
          error: getPermissionMessage(systemLocation.permission, systemLocation.error),
          permission: systemLocation.permission,
        };
      }

      if (ipCityTrusted && ipCity) {
        return {
          city: ipCity,
          coordinates: ipResult?.coordinates ?? null,
          loading: false,
          error: getPermissionMessage(systemLocation.permission, systemLocation.error),
          permission: systemLocation.permission,
          source: 'ip',
        };
      }

      // 定位不可信（未授权 / IP 在境外 / 服务失败）：默认镇江
      return {
        city: DEFAULT_CITY,
        coordinates: DEFAULT_COORDINATES,
        loading: false,
        error: null,
        permission: systemLocation.permission,
        source: 'default',
      };
    });
  }, []);

  useEffect(() => {
    // 已手动指定城市时不自动定位，直接按城市查天气
    if (!manualCity) {
      void refreshLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 用户在设置中补填/修正高德 Key 后，如果当前仍显示“当前位置”且已有系统坐标，自动用高德重查一次城市名
  useEffect(() => {
    const key = (options.amapKey ?? '').trim();
    const scode = (options.amapSecurityCode ?? '').trim();
    if (!key || location.source !== 'system' || !location.coordinates || location.city !== '当前位置') {
      return;
    }

    let cancelled = false;
    const coords = location.coordinates;
    const timer = window.setTimeout(() => {
      void reverseGeocodeWithAmap(coords.lat, coords.lon, key, scode, httpGetText).then(res => {
        if (cancelled) {
          return;
        }
        if (res.city) {
          setLocation(prev =>
            prev.source === 'system' && prev.city === '当前位置'
              ? { ...prev, city: res.city!, error: null }
              : prev,
          );
        } else if (res.error) {
          setLocation(prev =>
            prev.source === 'system' && prev.city === '当前位置'
              ? { ...prev, error: res.error }
              : prev,
          );
        }
      });
    }, 600);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [options.amapKey, options.amapSecurityCode, location.source, location.coordinates, location.city]);

  const statusText = useMemo(() => {
    if (location.loading) {
      return '正在请求系统定位权限...';
    }

    if (location.source === 'system') {
      return location.error
        ? `已开启系统定位，但城市名识别失败：${location.error}`
        : '已开启系统定位，天气会自动跟随当前位置';
    }

    if (location.source === 'manual') {
      return '当前使用手动城市，点击定位按钮可恢复自动定位';
    }

    if (location.permission === 'denied') {
      return '未授予系统定位权限，当前使用 IP 城市定位（系统设置中授权后可自动定位）';
    }

    if (location.permission === 'restricted') {
      return '系统限制了定位访问，当前使用 IP 城市定位';
    }

    if (location.permission === 'services-disabled') {
      return '系统定位服务已关闭，当前使用 IP 城市定位';
    }

    if (location.source === 'ip') {
      return '当前使用 IP 城市定位';
    }

    if (location.source === 'default') {
      return '未能获取到可信定位，默认显示镇江天气；可手动输入城市或点定位按钮重试';
    }

    return location.error;
  }, [location]);

  return {
    city: location.city,
    coordinates: location.coordinates,
    loading: location.loading,
    error: location.error,
    permission: location.permission,
    source: location.source,
    statusText,
    setCity: updateCity,
    refreshLocation,
  };
}
