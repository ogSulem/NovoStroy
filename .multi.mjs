import puppeteer from 'puppeteer-core';
const W = Number(process.argv[2]||390), H = Number(process.argv[3]||844), tpl = process.argv[4]||'Баня';
const labels = process.argv.slice(5);
const browser = await puppeteer.launch({ executablePath: '/tmp/chromium', headless: true,
  args: ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars','--mute-audio'],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 2, isMobile: W < 700, hasTouch: W < 700 }, protocolTimeout: 90000 });
const page = await browser.newPage();
page.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0,200)));
page.on('console', m => { if (m.type()==='error' && !/404/.test(m.text())) console.log('CONSOLE', m.text().slice(0,150)); });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('novostroy-hints-v1','1'); } catch {} });
await page.goto('http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
await new Promise(r => setTimeout(r, 1200));
await page.evaluate((t) => [...document.querySelectorAll('button')].find(b => (b.textContent||'').includes(t))?.click(), tpl);
await new Promise(r => setTimeout(r, 3500));
for (const label of labels) {
  await page.evaluate(() => document.querySelector('button[aria-label="Все разделы"]')?.click());
  await new Promise(r => setTimeout(r, 700));
  const ok = await page.evaluate((l) => {
    const b = [...document.querySelectorAll('[role="dialog"] button')].find(x => (x.textContent||'').trim().startsWith(l));
    b?.click(); return !!b;
  }, label);
  await new Promise(r => setTimeout(r, 1300));
  const slug = label.replace(/[^а-яёa-z0-9]+/gi,'_');
  await page.screenshot({ path: `/tmp/shots/${slug}.png` });
  await page.evaluate(() => document.querySelector('.app-shell')?.scrollTo(0, 900));
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: `/tmp/shots/${slug}-2.png` });
  console.log(label, ok);
}
await browser.close();
