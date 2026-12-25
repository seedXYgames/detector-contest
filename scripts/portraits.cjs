// Rigenera le miniature di public/relics. Le fotografie di Poly Haven (CC0) servono solo qui e si scaricano in bake/.
// Uso: node scripts/portraits.cjs [--gear] [--finds] [--only=chiave,chiave] [--part=1/3]
const { createServer } = require('vite'), fs = require('node:fs');
const { chromium } = require('playwright');
const SOURCES = { 'studio_small_09.hdr': 'HDRIs/hdr/1k/studio_small_09_1k.hdr', ...Object.fromEntries([['brown_leather', 'albedo', 'diff'], ['brown_leather', 'nor_gl'], ['rusty_metal_04', 'diff'], ['rusty_metal_04', 'nor_gl'], ['leather_white', 'nor_gl']].map(([a, m, as = m]) => [`${a}_${as}_4k.jpg`, `Textures/jpg/4k/${a}/${a}_${m}_4k.jpg`])) };
const flag = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
(async () => {
  fs.mkdirSync('scripts/bake', { recursive: true });
  for (const [file, path] of Object.entries(SOURCES)) if (!fs.existsSync('scripts/bake/' + file)) {
    const r = await fetch('https://dl.polyhaven.org/file/ph-assets/' + path);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    fs.writeFileSync('scripts/bake/' + file, Buffer.from(await r.arrayBuffer()));
  }
  const [part, parts] = (flag('part') ?? '1/1').split('/').map(Number), only = flag('only')?.split(',');
  const server = await createServer({ configFile: false, logLevel: 'error', server: { host: '127.0.0.1', port: 18143 + part, hmr: false } });
  await server.listen();
  const browser = await chromium.launch({ ...(process.env.CHROME ? { channel: 'chrome' } : {}), args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const save = (name, uri) => fs.writeFileSync(`public/relics/${name}.webp`, Buffer.from(uri.split(',')[1], 'base64'));
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(e.message)); page.on('console', (m) => { if (m.type() === 'error') console.error(m.text().slice(0, 300)); });
    page.setDefaultTimeout(120000);
    await page.route('**/bake/**', (r) => r.fulfill({ path: 'scripts/bake/' + r.request().url().split('/bake/')[1] }));
    await page.route('**/studio.html', (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
    await page.goto(server.resolvedUrls.local[0] + 'studio.html');
    await page.evaluate(() => import('/scripts/portraits.ts'));
    const pick = (l) => l.filter((k) => !only || only.includes(k));
    if (!process.argv.includes('--gear')) for (const [n, key] of pick(await page.evaluate(() => window.keys)).entries()) {
      if (n % parts !== part - 1) continue;
      const list = flag('variant') ? [Number(flag('variant'))] : [0, 1, 2, 3, 4];
      for (const i of list) save(`${key}-${i < 4 ? i : 'rest'}`, await page.evaluate(([k, i]) => window.portrait(k, i), [key, i]));
      console.log(key);
    }
    if (part === 1 && !process.argv.includes('--finds')) for (const key of pick(await page.evaluate(() => window.gear))) { save(key, await page.evaluate((k) => window.tool(k), key)); console.log(key); }
    if (process.env.LINEUP) fs.writeFileSync(process.env.LINEUP, Buffer.from((await page.evaluate(() => window.lineup())).split(',')[1], 'base64'));
  } finally { await browser.close(); await server.close(); }
})();
