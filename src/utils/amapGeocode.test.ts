import { describe, expect, it, vi } from 'vitest';
import {
  extractAmapCity,
  formatAmapError,
  reverseGeocodeByAmapRest,
  reverseGeocodeWithAmap,
  wgs84ToGcj02,
} from './amapGeocode';

describe('amapGeocode', () => {
  it('converts China WGS84 coordinates to GCJ-02 and keeps overseas unchanged', () => {
    const zhenjiang = wgs84ToGcj02(32.19, 119.43);
    expect(Math.abs(zhenjiang.lat - 32.19)).toBeLessThan(0.01);
    expect(Math.abs(zhenjiang.lon - 119.43)).toBeLessThan(0.01);
    expect(zhenjiang.lat).not.toBe(32.19);

    const tokyo = wgs84ToGcj02(35.6762, 139.6503);
    expect(tokyo).toEqual({ lat: 35.6762, lon: 139.6503 });
  });

  it('extracts city name for regular cities, municipalities, county-level cities and SARs', () => {
    expect(extractAmapCity({ province: '江苏省', city: '镇江市', district: '润州区' })).toBe('镇江');
    expect(extractAmapCity({ province: '北京市', city: [], district: '朝阳区' })).toBe('北京');
    expect(extractAmapCity({ province: '上海市', city: '', district: '浦东新区' })).toBe('上海');
    expect(extractAmapCity({ province: '湖北省', city: [], district: '仙桃市' })).toBe('仙桃');
    expect(extractAmapCity({ province: '香港特别行政区', city: [] })).toBe('香港');
    expect(extractAmapCity({ province: '吉林省', city: '延边朝鲜族自治州' })).toBe('延边朝鲜族自治州');
    expect(extractAmapCity(null)).toBeNull();
  });

  it('formats common Amap error codes into clear Chinese hints', () => {
    expect(formatAmapError('INVALID_USER_SCODE')).toContain('安全密钥');
    expect(formatAmapError('INVALID_USER_KEY')).toContain('Key 无效');
    expect(formatAmapError('USERKEY_PLAT_NOMATCH')).toContain('平台类型');
    expect(formatAmapError('INVALID_USER_DOMAIN')).toContain('域名白名单');
  });

  it('resolves city via Amap REST API when status is 1', async () => {
    const fetcher = vi.fn(async (_url: string) =>
      JSON.stringify({
        status: '1',
        info: 'OK',
        regeocode: {
          addressComponent: { province: '江苏省', city: '镇江市', district: '京口区' },
        },
      }),
    );

    const res = await reverseGeocodeByAmapRest(32.19, 119.43, 'test-key', fetcher);
    expect(res).toEqual({ city: '镇江', error: null });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toContain('restapi.amap.com/v3/geocode/regeo?key=test-key');
  });

  it('returns empty result without calling network when amapKey is blank', async () => {
    const fetcher = vi.fn();
    const res = await reverseGeocodeWithAmap(32.19, 119.43, '   ', '', fetcher);
    expect(res).toEqual({ city: null, error: null });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('surfaces formatted error when REST fails and JS SDK unavailable in node env', async () => {
    const fetcher = vi.fn(async () =>
      JSON.stringify({ status: '0', info: 'USERKEY_PLAT_NOMATCH', infocode: '10009' }),
    );
    const res = await reverseGeocodeWithAmap(32.19, 119.43, 'js-only-key', '', fetcher);
    expect(res.city).toBeNull();
    expect(res.error).toContain('平台类型');
  });
});
