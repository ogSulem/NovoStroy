import puppeteer from 'puppeteer-core';
const [W, tag, section, theme] = [Number(process.argv[2]||390), process.argv[3]||'x', process.argv[4]||'Стены и проёмы', process.argv[5]||'dark'];
const browser = await puppeteer.launch({ executablePath: '/tmp/chromium', headless: true,
  args: ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--use-angle=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars','--mute-audio'],
  defaultViewport: { width: W, height: 900, deviceScaleFactor: 2, isMobile: W < 700, hasTouch: W < 700 }, protocolTimeout: 120000 });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0,200)));
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('novostroy-hints-v1','1'); } catch {} });
await page.goto('http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
await new Promise(r => setTimeout(r, 1200));
await page.evaluate(() => [...document.querySelectorAll('button')].find(x => (x.textContent||'').trim().startsWith('Дом 12×8'))?.click());
await new Promise(r => setTimeout(r, 3200));
if (theme === 'light') {
  await page.evaluate(() => document.querySelector('[aria-label="Сменить тему"]')?.click());
  await new Promise(r => setTimeout(r, 900));
}
if (W < 700) {
  await page.evaluate(() => document.querySelector('[aria-label="Все разделы"]')?.click());
  await new Promise(r => setTimeout(r, 400));
  await page.evaluate((s) => { const b=[...document.querySelectorAll('button')].find(x=>(x.textContent||'').trim().startsWith(s)); b&&b.click(); }, section);
  await new Promise(r => setTimeout(r, 700));
  await page.evaluate(() => document.querySelector('[role="dialog"][aria-label="Все разделы"] [aria-label="Закрыть"]')?.click());
  await new Promise(r => setTimeout(r, 700));
} else {
  await page.evaluate((s) => { const b=[...document.querySelectorAll('button')].find(x=>(x.textContent||'').trim().startsWith(s)); b&&b.click(); }, section);
  await new Promise(r => setTimeout(r, 900));
}
await page.evaluate(() => { const s=document.querySelector('.app-panel-scroll'); if (s) window.scrollTo(0, Math.max(0, s.getBoundingClientRect().top + window.scrollY - 56)); });
await new Promise(r => setTimeout(r, 400));
await page.screenshot({ path: `/tmp/shots/${tag}.png` });
console.log('errs', JSON.stringify(errs));
await browser.close();
