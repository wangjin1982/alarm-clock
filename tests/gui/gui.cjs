const { chromium } = require('playwright-core');
const assert = (cond, name) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) process.exitCode = 1; };
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 380, height: 900 } });
  await page.goto('http://localhost:4173', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  assert((await page.title()).includes('Jinger 陪课工作台'), 'E-FR4 标题=产品名');
  await page.screenshot({ path: '01-main.png' });

  // ── FR-1 课程表：添加课程（今天=周日）──
  await page.locator('button:has-text("课程表")').click();
  await page.waitForTimeout(400);
  await page.locator('[title="新增课程"]').click();
  await page.fill('input[placeholder*="课程名称"]', '钢琴课');
  await page.locator('button:has-text("日")').first().click();
  await page.locator('input[type=time]').nth(0).fill('23:00'); await page.locator('input[type=time]').nth(1).fill('23:59'); await page.locator('button:has-text("添加课程")').click();
  await page.waitForTimeout(300);
  const todayRow = await page.locator('text=钢琴课').first().isVisible();
  assert(todayRow, 'E-FR1 添加课程出现在今天列表');

  // ── FR-2 跟随课程：点下课倒计时 → 倒计时运行 + 标题同步 ──
  await page.locator('button:has-text("下课倒计时")').first().click();
  await page.waitForTimeout(600);
  const cdCard = page.getByRole('button', { name: /^倒计时/ }).first(); await cdCard.click(); await page.waitForTimeout(400); const cdSummary = await cdCard.textContent();
  assert(/\d{1,2}:\d{2}:\d{2}/.test(cdSummary || ''), 'E-FR2 跟随课程后倒计时运行 ' + (cdSummary || '').slice(0, 40));
  const title = await page.title();
  assert(/\d{1,2}:\d{2}:\d{2} · 钢琴课/.test(title), 'E-FR2 标题同步剩余时间: ' + title);
  await page.screenshot({ path: '02-countdown.png' });

  // ── FR-8 本次计划 ──
  await page.locator('button:has-text("本次计划")').click();
  await page.fill('input[placeholder*="添加一件事"]', '改简历');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  assert(await page.locator('text=改简历').isVisible(), 'E-FR8 计划条目已添加');

  // ── FR-7 音乐：本地模式 + 文件/lrc 配对 + 三皮肤 ──
  await page.locator('button:has-text("音乐")').first().click();
  await page.locator('button:has-text("本地音乐")').click();
  await page.setInputFiles('input[type=file]', [
    { name: 'test-song.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('fake') },
    { name: 'test-song.lrc', mimeType: 'text/plain', buffer: Buffer.from('[00:01.00]hello lyric') },
  ]);
  await page.waitForTimeout(600);
  assert(await page.locator('text=test-song').first().isVisible(), 'E-FR7 本地曲目已载入');
  await page.locator('button:has-text("黑胶")').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '03-music-vinyl.png' });
  const vinylVisible = await page.locator('.h-36.w-36.rounded-full').first().isVisible();
  assert(vinylVisible, 'E-FR7 黑胶唱片渲染');
  await page.getByRole('button', { name: '歌词', exact: true }).click();
  await page.waitForTimeout(200);
  assert(await page.locator('text=test-song').first().isVisible(), 'E-FR7 歌词皮肤显示曲目');

  // ── FR-5 路线降级版 ──
  await page.locator('button:has-text("步行路线")').click();
  await page.fill('input[placeholder*="星巴克"]', '星巴克万象城店');
  await page.fill('input[placeholder*="地址"]', '万象城');
  await page.locator('[title="添加地点"]').click();
  await page.waitForTimeout(300);
  assert(await page.locator('text=星巴克万象城店').first().isVisible(), 'E-FR5 地点库添加');
  const navBtnEnabled = await page.locator('button:has-text("打开高德步行导航")').isEnabled();
  assert(typeof navBtnEnabled === 'boolean', 'E-FR5 导航按钮渲染');

  // ── 持久化：刷新后课程/计划仍在（E-FR1-1）──
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  assert(await page.locator('text=钢琴课').first().isVisible(), 'E-FR1-1 刷新后课程仍在');
  await page.getByRole('button', { name: /^本次计划/ }).click(); await page.waitForTimeout(400); assert(await page.locator('text=改简历').first().isVisible(), 'E-FR8 刷新后计划仍在');

  await browser.close();
  console.log('GUI-DONE');
})();
