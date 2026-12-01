// 滴答滴 · 本地网易云服务（M3-2 完整版）
// 仅供本机个人自用；基于社区维护的 NeteaseCloudMusicApi（原版 2024 年被网易法律投诉下架）。
// 无状态设计：登录 cookie 由前端保存，每次请求经 x-napi-cookie 头携带。
// 非官方接口可能随网易调整失效——前端已有外链歌单 + 本地音乐双兜底。

const http = require('http');
const api = require('NeteaseCloudMusicApi');

const PORT = 3900;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-napi-cookie',
};

function send(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...CORS });
  res.end(JSON.stringify(payload));
}

function cookieOf(req) {
  return req.headers['x-napi-cookie'] || '';
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const q = url.searchParams;
  const cookie = cookieOf(req);

  try {
    switch (url.pathname) {
      case '/api/ping':
        return send(res, 200, { ok: true, name: 'dida-netease-api' });

      // 扫码登录第一步：获取 unikey（前端据此渲染二维码并轮询 check）
      case '/api/qr/key': {
        const r = await api.login_qr_key({});
        return send(res, 200, { key: r.body.data.unikey });
      }

      // 二维码图片（此 fork 的 create 只负责生成图，不负责轮询状态）
      case '/api/qr/img': {
        const r = await api.login_qr_create({ key: q.get('key'), qrimg: true });
        return send(res, 200, {
          qrurl: r.body.data.qrurl,
          qrimg: r.body.data.qrimg || null,
        });
      }

      // 轮询扫码状态（login_qr_check）。800=过期 801=待扫 802=已扫待确认 803=成功(携带 cookie)
      case '/api/qr/check': {
        const r = await api.login_qr_check({ key: q.get('key'), cookie });
        return send(res, 200, {
          code: r.body.code ?? 801,
          message: r.body.message || '',
          cookie: typeof r.body.cookie === 'string'
            ? r.body.cookie
            : (r.cookie || []).join('; '),
        });
      }

      // 验证 cookie 并返回账号信息
      case '/api/account': {
        const r = await api.login_status({ cookie });
        const profile = r.body.data?.profile || r.body.profile || null;
        return send(res, 200, {
          loggedin: Boolean(profile),
          userId: profile?.userId ?? null,
          nickname: profile?.nickname ?? null,
          avatarUrl: profile?.avatarUrl ?? null,
        });
      }

      // 登录用户的歌单列表
      case '/api/playlists': {
        const uid = q.get('uid');
        const r = await api.user_playlist({ uid, cookie, limit: 40, offset: 0 });
        const lists = (r.body.playlist || []).map(p => ({
          id: p.id,
          name: p.name,
          count: p.trackCount,
          cover: p.coverImgUrl,
        }));
        return send(res, 200, { playlists: lists });
      }

      // 歌单内全部曲目
      case '/api/playlist/tracks': {
        const r = await api.playlist_track_all({ id: q.get('id'), cookie, limit: 300 });
        const tracks = (r.body.songs || []).map(s => ({
          id: s.id,
          name: s.name,
          artist: (s.ar || []).map(a => a.name).join('/'),
          free: (s.fee ?? 0) === 0 || (s.fee ?? 0) === 8, // 0/8=可播，1=VIP
        }));
        return send(res, 200, { tracks });
      }

      // 播放地址（可能为 null：无 VIP 听 VIP 歌）
      case '/api/song/url': {
        const r = await api.song_url_v1({ id: q.get('id'), cookie, level: 'exhigh' });
        const d = (r.body.data || [])[0] || {};
        return send(res, 200, { url: d.url || null, type: d.type || null, level: d.level || null });
      }

      // 歌词（LRC）
      case '/api/lyric': {
        const r = await api.lyric_new({ id: q.get('id'), cookie });
        return send(res, 200, { lrc: r.body?.lrc?.lyric || '' });
      }

      default:
        return send(res, 404, { error: 'not found' });
    }
  } catch (err) {
    console.error('[dida-netease]', url.pathname, err.message || err);
    return send(res, 502, { error: err.message || String(err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[dida-netease] listening on http://127.0.0.1:${PORT} (本机自用)`);
});
