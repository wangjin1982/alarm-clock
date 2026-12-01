// 滴答滴 · 局域网分发：把 release/ 目录挂到 0.0.0.0:4180，
// 平板浏览器访问 http://<PC IP>:4180 即可下载 APK 安装。
// 用法：node distribute.js  （或 滴答滴平板分发.bat）

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4180;
const ROOT = path.join(__dirname, '..', 'release');

const MIME = {
  '.apk': 'application/vnd.android.package-archive',
  '.exe': 'application/octet-stream',
  '.md': 'text/plain; charset=utf-8',
};

const os = require('os');
const nets = Object.values(os.networkInterfaces())
  .flat()
  .filter(n => n && n.family === 'IPv4' && !n.internal)
  .map(n => n.address);

http
  .createServer((req, res) => {
    const name = decodeURIComponent(req.url.slice(1)) || '__list__';
    const file = path.join(ROOT, name);
    if (!file.startsWith(ROOT)) {
      res.writeHead(403);
      return res.end('forbidden');
    }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        // 目录列表
        const items = fs
          .readdirSync(ROOT)
          .map(f => `<li><a href="/${encodeURIComponent(f)}">${f}</a></li>`)
          .join('');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<h2>滴答滴 · 平板分发</h2><ul>${items}</ul>`);
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st.size,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`,
      });
      fs.createReadStream(file).pipe(res);
    });
  })
  .listen(PORT, '0.0.0.0', () => {
    console.log(`[滴答滴分发] 平板浏览器打开以下任一地址（同一 WiFi）:`);
    nets.forEach(ip => console.log(`  http://${ip}:${PORT}/`));
    console.log('  然后点击 APK 文件下载安装（允许未知来源）。');
  });
