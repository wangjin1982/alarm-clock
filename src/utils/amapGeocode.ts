// 高德逆地理编码（坐标 → 中文城市名）
// 同时兼容两种高德 Key：
// 1. Web端 (JS API) Key + securityJsCode（通过 AMap.Geocoder 调用）
// 2. Web服务 Key（通过 restapi.amap.com/v3/geocode/regeo 调用）

export interface AmapAddressComponent {
  city?: string | string[];
  province?: string | string[];
  district?: string | string[];
}

export interface AmapRegeoResult {
  city: string | null;
  error: string | null;
}

export type TextFetcher = (url: string, timeoutMs?: number) => Promise<string | null>;

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

function outOfChina(lat: number, lon: number): boolean {
  return lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320.0 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLon(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
  return ret;
}

/** 浏览器/系统定位返回 WGS84，高德地图使用 GCJ-02；国内坐标自动转换，境外原样返回 */
export function wgs84ToGcj02(lat: number, lon: number): { lat: number; lon: number } {
  if (outOfChina(lat, lon)) {
    return { lat, lon };
  }
  let dLat = transformLat(lon - 105.0, lat - 35.0);
  let dLon = transformLon(lon - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLon = (dLon * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return { lat: lat + dLat, lon: lon + dLon };
}

function pickStr(value: string | string[] | undefined): string {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (Array.isArray(value)) {
    const first = value.find(item => typeof item === 'string' && item.trim() !== '');
    return first ? first.trim() : '';
  }
  return '';
}

/**
 * 从高德 addressComponent 提取展示用城市名：
 * - 普通地级市：city="镇江市" → "镇江"
 * - 直辖市：city=[] / ""，province="北京市" → "北京"
 * - 省直辖县级行政区：city=[]，province="湖北省"，district="仙桃市" → "仙桃"
 * - 特别行政区：province="香港特别行政区" → "香港"
 */
export function extractAmapCity(ac: AmapAddressComponent | null | undefined): string | null {
  if (!ac) {
    return null;
  }
  const city = pickStr(ac.city);
  const province = pickStr(ac.province);
  const district = pickStr(ac.district);

  if (city) {
    return city.replace(/市$/, '') || city;
  }
  if (province.endsWith('市')) {
    return province.replace(/市$/, '') || province;
  }
  if (province.endsWith('特别行政区')) {
    return province.replace(/特别行政区$/, '') || province;
  }
  if (district) {
    return district.replace(/市$/, '') || district;
  }
  if (province) {
    return province.replace(/省$/, '') || province;
  }
  return null;
}

export function formatAmapError(codeOrInfo: string | null | undefined): string {
  const code = (codeOrInfo ?? '').trim();
  if (!code) {
    return '高德逆地理查询失败，请检查网络或 Key 配置';
  }
  if (code.includes('INVALID_USER_SCODE')) {
    return '高德安全密钥（securityJsCode）不匹配，请在设置中核对';
  }
  if (code.includes('INVALID_USER_KEY')) {
    return '高德 Key 无效，请在设置中核对是否复制完整';
  }
  if (code.includes('USERKEY_PLAT_NOMATCH')) {
    return '高德 Key 平台类型不匹配（请选择 Web端 JS API 并填安全密钥，或选 Web服务）';
  }
  if (code.includes('INVALID_USER_DOMAIN')) {
    return '高德 Key 限制了域名白名单，请在控制台留空或放行';
  }
  if (code.includes('DAILY_QUERY_OVER_LIMIT') || code.includes('CUQPS_HAS_EXCEEDED_THE_LIMIT')) {
    return '高德 Key 调用额度受限，请稍后再试';
  }
  return `高德城市识别失败（${code}）`;
}

// ── 高德 Web端 JS API 加载器（支持运行时更换 Key/安全密钥）──

interface AMapGeocoderInstance {
  getAddress: (
    lnglat: [number, number],
    callback: (
      status: string,
      result: string | { info?: string; regeocode?: { addressComponent?: AmapAddressComponent } },
    ) => void,
  ) => void;
}

interface AMapGlobal {
  Geocoder?: new (opts?: { extensions?: string }) => AMapGeocoderInstance;
  plugin?: (name: string | string[], callback: () => void) => void;
}

declare global {
  interface Window {
    _AMapSecurityConfig?: { securityJsCode?: string };
    AMap?: AMapGlobal;
  }
}

let loadedSignature = '';
let loadingPromise: Promise<AMapGlobal | null> | null = null;

function loadAmapJsSdk(amapKey: string, amapSecurityCode: string, timeoutMs = 8000): Promise<AMapGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const sig = `${amapKey}::${amapSecurityCode}`;
  if (loadedSignature === sig && window.AMap) {
    return Promise.resolve(window.AMap);
  }
  if (loadingPromise && loadedSignature === sig) {
    return loadingPromise;
  }

  // Key 或安全密钥变更时清理旧脚本与全局对象，重新加载
  const existing = document.querySelectorAll('script[data-amap-loader="1"]');
  existing.forEach(node => node.remove());
  delete window.AMap;

  if (amapSecurityCode) {
    window._AMapSecurityConfig = { securityJsCode: amapSecurityCode };
  } else {
    delete window._AMapSecurityConfig;
  }

  loadedSignature = sig;
  loadingPromise = new Promise<AMapGlobal | null>(resolve => {
    const script = document.createElement('script');
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(amapKey)}&plugin=AMap.Geocoder`;
    script.async = true;
    script.dataset.amapLoader = '1';

    let settled = false;
    const finish = (val: AMapGlobal | null) => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      if (!val) {
        loadedSignature = '';
        loadingPromise = null;
      }
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    script.onload = () => finish(window.AMap ?? null);
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  });

  return loadingPromise;
}

export async function reverseGeocodeByAmapJs(
  lat: number,
  lon: number,
  amapKey: string,
  amapSecurityCode: string,
  timeoutMs = 8000,
): Promise<AmapRegeoResult> {
  const AMap = await loadAmapJsSdk(amapKey, amapSecurityCode, timeoutMs);
  if (!AMap) {
    return { city: null, error: 'AMAP_JS_LOAD_FAILED' };
  }

  const gcj = wgs84ToGcj02(lat, lon);

  return new Promise<AmapRegeoResult>(resolve => {
    let settled = false;
    const done = (res: AmapRegeoResult) => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      resolve(res);
    };

    const timer = window.setTimeout(() => done({ city: null, error: 'AMAP_JS_TIMEOUT' }), timeoutMs);

    const runGeocoder = () => {
      try {
        if (!AMap.Geocoder) {
          done({ city: null, error: 'AMAP_GEOCODER_UNAVAILABLE' });
          return;
        }
        const geocoder = new AMap.Geocoder({ extensions: 'base' });
        geocoder.getAddress([gcj.lon, gcj.lat], (status, result) => {
          if (status === 'complete' && typeof result === 'object' && result?.regeocode?.addressComponent) {
            const city = extractAmapCity(result.regeocode.addressComponent);
            done(city ? { city, error: null } : { city: null, error: 'EMPTY_ADDRESS' });
            return;
          }
          const info = typeof result === 'string' ? result : result?.info || status || 'UNKNOWN_ERROR';
          done({ city: null, error: info });
        });
      } catch (err) {
        done({ city: null, error: err instanceof Error ? err.message : 'AMAP_JS_EXCEPTION' });
      }
    };

    if (AMap.Geocoder) {
      runGeocoder();
    } else if (typeof AMap.plugin === 'function') {
      AMap.plugin('AMap.Geocoder', runGeocoder);
    } else {
      done({ city: null, error: 'AMAP_GEOCODER_UNAVAILABLE' });
    }
  });
}

export async function reverseGeocodeByAmapRest(
  lat: number,
  lon: number,
  amapKey: string,
  fetcher: TextFetcher,
): Promise<AmapRegeoResult> {
  try {
    const gcj = wgs84ToGcj02(lat, lon);
    const url = `https://restapi.amap.com/v3/geocode/regeo?key=${encodeURIComponent(amapKey)}&location=${gcj.lon.toFixed(6)},${gcj.lat.toFixed(6)}&extensions=base`;
    const text = await fetcher(url, 6000);
    if (!text) {
      return { city: null, error: 'AMAP_REST_NETWORK_ERROR' };
    }
    const data = JSON.parse(text) as {
      status?: string;
      info?: string;
      infocode?: string;
      regeocode?: { addressComponent?: AmapAddressComponent };
    };
    if (data.status === '1') {
      const city = extractAmapCity(data.regeocode?.addressComponent);
      return city ? { city, error: null } : { city: null, error: 'EMPTY_ADDRESS' };
    }
    return { city: null, error: data.info || data.infocode || 'AMAP_REST_ERROR' };
  } catch {
    return { city: null, error: 'AMAP_REST_EXCEPTION' };
  }
}

/**
 * 统一入口：根据是否填写 securityJsCode 智能决定先走 JS API 还是 Web服务 REST，
 * 任一通道失败时自动尝试另一通道，兼容用户创建任一种高德 Key。
 */
export async function reverseGeocodeWithAmap(
  lat: number,
  lon: number,
  amapKey: string,
  amapSecurityCode: string,
  fetcher: TextFetcher,
): Promise<AmapRegeoResult> {
  const key = amapKey.trim();
  const scode = amapSecurityCode.trim();
  if (!key) {
    return { city: null, error: null };
  }

  if (scode) {
    const jsRes = await reverseGeocodeByAmapJs(lat, lon, key, scode);
    if (jsRes.city) {
      return jsRes;
    }
    const restRes = await reverseGeocodeByAmapRest(lat, lon, key, fetcher);
    if (restRes.city) {
      return restRes;
    }
    return { city: null, error: formatAmapError(jsRes.error || restRes.error) };
  }

  const restRes = await reverseGeocodeByAmapRest(lat, lon, key, fetcher);
  if (restRes.city) {
    return restRes;
  }
  const jsRes = await reverseGeocodeByAmapJs(lat, lon, key, '');
  if (jsRes.city) {
    return jsRes;
  }
  return { city: null, error: formatAmapError(restRes.error || jsRes.error) };
}
