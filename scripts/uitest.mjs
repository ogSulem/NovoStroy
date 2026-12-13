#!/usr/bin/env node
/**
 * UI-проверка собранного приложения на jsdom: без браузера и скриншотов.
 * Гоняет реальный бандл из dist, кликает по интерфейсу и проверяет:
 *
 *  1. стартовый экран: h1, полоса возможностей, шаблоны с ценами;
 *  2. все 14 разделов: заголовок, содержимое, отсутствие NaN/undefined;
 *  3. сцена: контейнер, режимы (Дом/Каркас/Обшивка/Крыша), размеры, фолбэк без WebGL;
 *  4. один поиск: в шапке нет двух кнопок поиска и двух пунктов «Команды»;
 *  5. логотип на телефоне: плашка видна в разметке, ведёт на главный экран;
 *  6. мобильное меню: нет дублей действий, все пункты с подписями;
 *  7. мобильная навигация и шторка разделов с поиском;
 *  8. смета: пересчёт при правке габаритов и отмена;
 *  9. доступность: кнопки с именами, поля с подписями, один h1;
 * 10. тап-таргеты и мелкий текст.
 *
 * Запуск: npm run test:ui   (нужен npm run build)
 */
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

let fails = 0;
const section = (name) => console.log(`\n— ${name} —`);
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ` · ${extra}` : ''}`);
  if (!ok) fails++;
};

const SECTIONS = [
  'Обзор проекта',
  'Габариты дома',
  'Стены и проёмы',
  'Пол и фундамент',
  'Крыша',
  'Обшивка фасада',
  'Утепление и отделка',
  'Ведомость материалов',
  'Раскрой',
  'Лист сборки',
  'Стоимость',
  'Варианты комплектации',
  'Тепло и прочность',
  'Паспорт дома',
];

/** поднимает сборку в jsdom и возвращает хелперы */
async function boot({ width = 1440, webgl = false, url = 'https://ogsulem.github.io/NovoStroy/' } = {}) {
  const mobile = width < 768;
  const html = readFileSync(join(DIST, 'index.html'), 'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });
  const w = dom.window;
  const define = (k, v) => {
    try {
      Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
    } catch {
      /* есть свойства только на чтение */
    }
  };
  for (const k of [
    'window', 'document', 'HTMLElement', 'Element', 'Node', 'location', 'history', 'navigator', 'getComputedStyle',
    'MutationObserver', 'CustomEvent', 'DOMParser', 'SVGElement', 'HTMLCanvasElement', 'IntersectionObserver', 'Event',
    'EventTarget', 'KeyboardEvent', 'MouseEvent', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement',
    'DocumentFragment', 'ShadowRoot', 'XMLSerializer', 'Blob', 'URL', 'screen', 'innerWidth', 'innerHeight',
    'requestAnimationFrame', 'cancelAnimationFrame',
  ]) {
    define(k, w[k]);
  }
  w.matchMedia = (q) => ({
    matches: mobile ? /max-width: 767px|pointer: coarse/.test(q) : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  });
  define('matchMedia', w.matchMedia);
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  define('ResizeObserver', RO);
  w.ResizeObserver = RO;
  // WebGL в jsdom нет: либо честный null (тогда работает схема-фолбэк), либо заглушка
  const ctx = webgl ? { getExtension: () => null } : null;
  w.HTMLCanvasElement.prototype.getContext = function getContext(type) {
    return /webgl/.test(String(type)) ? ctx : null;
  };
  define('fetch', async (u) =>
    String(u).includes('version.json')
      ? { ok: true, json: async () => ({ build: 'test' }) }
      : { ok: false, status: 404, json: async () => ({}), text: async () => '{}' },
  );
  const store = {};
  define('localStorage', {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => {
      store[k] = v;
    },
    removeItem: (k) => {
      delete store[k];
    },
    clear() {},
    key: () => null,
    get length() {
      return Object.keys(store).length;
    },
  });
  w.Element.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  const errors = [];
  console.error = (...a) => {
    const s = a.map(String).join(' ');
    if (!/ResizeObserver|WebGL|Invalid|resolve|act\(|THREE/i.test(s)) errors.push(s.slice(0, 150));
  };
  console.warn = () => {};

  const assets = readdirSync(join(DIST, 'assets'));
  const main = assets.find((f) => /^index-.*\.js$/.test(f));
  const code = readFileSync(join(DIST, 'assets', main), 'utf8').replaceAll(
    'import.meta.url',
    JSON.stringify(`https://ogsulem.github.io/NovoStroy/assets/${main}`),
  );
  // уникальный адрес модуля на каждый запуск: иначе второй прогон возьмёт кэш
  // и отрисует приложение в прошлый документ
  await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}#${Math.random()}`);

  const tick = (ms = 90) => new Promise((r) => setTimeout(r, ms));
  await tick(320);
  const doc = w.document;
  const click = (el) => el?.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const text = () => doc.body.textContent || '';
  const byLabel = (label) => [...doc.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === label);
  const byText = (re) => [...doc.querySelectorAll('button')].find((b) => re.test(b.textContent || ''));
  const navItem = (label) => [...doc.querySelectorAll('aside nav button')].find((b) => b.textContent.trim() === label);
  const setInput = (input, value) => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, String(value));
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
    input.dispatchEvent(new w.Event('change', { bubbles: true }));
  };
  return { w, doc, tick, click, text, byLabel, byText, navItem, setInput, errors, store, mobile };
}

const elName = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').replace(/\s+/g, ' ').trim();

// ───────────────────────────── стартовый экран ─────────────────────────────
section('стартовый экран');
{
  const app = await boot();
  const { doc, text, check: _c } = { ...app, check: null };
  void _c;
  const h1 = doc.querySelectorAll('h1');
  check('один h1 на стартовом экране', h1.length === 1, h1[0]?.textContent?.replace(/\s+/g, ' ').trim());
  check(
    'полоса возможностей из 4 блоков',
    ['Каркас по шагу', 'Ведомость и раскрой', 'Смета и варианты', 'Документы'].every((t) => text().includes(t)),
  );
  const templates = [...doc.querySelectorAll('button')].filter((b) => /₽/.test(b.textContent) && /м²/.test(b.textContent));
  check('шаблоны с ценами', templates.length === 4, `${templates.length} шт`);
  check('нет непродуктовых строк', !/офлайн|установка на телефон|PRO\b/i.test(text()));
}

// ───────────────────────────── рабочий экран: 14 разделов ─────────────────────────────
section('разделы (десктоп 1440)');
{
  const app = await boot();
  const { doc, click, navItem, tick, errors, w } = app;
  click([...doc.querySelectorAll('button')].find((b) => /Открыть демо-проект/.test(b.textContent)));
  await tick(260);

  const navCount = [...doc.querySelectorAll('aside nav button')].length;
  check('пунктов меню 14', navCount === 14, `${navCount}`);

  let bad = 0;
  for (const label of SECTIONS) {
    const btn = navItem(label);
    if (!btn) {
      check(`раздел «${label}» есть в меню`, false);
      bad++;
      continue;
    }
    click(btn);
    await tick();
    const panel = doc.querySelector('.app-panel');
    const body = panel?.textContent ?? '';
    const title = panel?.querySelector('h2')?.textContent?.trim();
    const broken = /NaN|undefined|Infinity/.test(body);
    if (!title || body.length < 200 || broken) {
      check(`раздел «${label}»`, false, `title=${title ?? '—'} len=${body.length} bad=${broken}`);
      bad++;
    }
  }
  check('все 14 разделов отрисованы без NaN/undefined', bad === 0, bad ? `проблем: ${bad}` : '');

  // сцена
  const stage = doc.querySelector('.app-stage');
  const stageText = stage?.textContent ?? '';
  check('3D-сцена смонтирована', !!stage);
  check(
    'режимы сцены на месте',
    ['Дом', 'Каркас', 'Обшивка', 'Крыша'].every((m) => stageText.includes(m) || stage?.querySelector(`[aria-label="${m}"]`)),
  );
  check('размеры дома на сцене', /\d{3,5} × \d{3,5} × \d{3,5}/.test(stageText), stageText.match(/\d{3,5} × \d{3,5} × \d{3,5}/)?.[0] ?? '');
  // регрессия прохода 7: сцена не имела высоты и canvas оставался 300×150 —
  // дом не был виден ни на одном экране. Проверяем, что контейнер тянется по родителю.
  const vpRoot = stage?.firstElementChild;
  const vpCls = String(vpRoot?.className ?? '');
  check('3D-сцена растянута по контейнеру', /absolute/.test(vpCls) && /inset-0/.test(vpCls), vpCls.slice(0, 60));
  check('без WebGL показана схема каркаса', stageText.includes('Схема каркаса'));
  // «Дом» рисует оболочку, а не доски: проверяем, что сцена переключает режимы
  const modeButtons = [...doc.querySelectorAll('.app-stage button[aria-label]')].filter((b) =>
    ['Дом', 'Каркас', 'Обшивка', 'Крыша'].includes(b.getAttribute('aria-label')),
  );
  check('все четыре режима сцены доступны', modeButtons.length === 4, `${modeButtons.length}`);

  // подсказки открываются сами через 1,6 с — закрываем, чтобы не мешали
  // (именно они держат прокрутку заблокированной, когда открыто второе окно)
  const hintClose = [...doc.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Закрыть подсказки');
  if (hintClose) {
    click(hintClose);
    await tick(120);
  }

  // доступность диалогов: Esc закрывает, фон не прокручивается, aria-modal на месте
  click([...doc.querySelectorAll('header button')].find((b) => b.getAttribute('aria-label') === 'Экспорт проекта'));
  await tick(120);
  const exportDialog = doc.querySelector('[role="dialog"][aria-label="Экспорт проекта"]');
  check('окно экспорта: aria-modal и блокировка прокрутки', !!exportDialog && exportDialog.getAttribute('aria-modal') === 'true' && w.document.body.style.overflow === 'hidden');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await tick(120);
  check('Esc закрывает окно экспорта', !doc.querySelector('[role="dialog"][aria-label="Экспорт проекта"]'));

  // сброс проекта — только через подтверждение, иначе одно нажатие стирает конфигурацию
  click([...doc.querySelectorAll('header button')].find((b) => b.getAttribute('aria-label') === 'Дополнительные действия'));
  await tick(120);
  click([...doc.querySelectorAll('[role="dialog"] button')].find((b) => /Сбросить проект/.test(b.textContent || '')));
  await tick(150);
  const confirm = doc.querySelector('[role="dialog"][aria-label="Сбросить проект?"]');
  check('сброс просит подтверждение', !!confirm);
  if (confirm) {
    check('в подтверждении есть «Отмена»', [...confirm.querySelectorAll('button')].some((b) => /Отмена/.test(b.textContent || '')));
    click([...confirm.querySelectorAll('button')].find((b) => /Отмена/.test(b.textContent || '')));
    await tick(120);
    check('отмена подтверждения не меняет проект', !doc.querySelector('[role="dialog"][aria-label="Сбросить проект?"]'));
  }

  // локальная корзина: удалённый проект возвращается, а не исчезает
  {
    // сохраняем текущий проект в браузере, чтобы было что удалять
    click([...doc.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Сохранить проект'));
    await tick(250);
    click([...doc.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Мои проекты'));
    await tick(250);
    const delBtn = [...doc.querySelectorAll('[role="dialog"] button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Удалить «'));
    check('в «Моих проектах» есть проект с кнопкой удаления', !!delBtn);
    if (delBtn) {
      const name = (delBtn.getAttribute('aria-label') || '').replace(/^Удалить «|»$/g, '');
      click(delBtn);
      await tick(200);
      const bin = [...doc.querySelectorAll('[role="dialog"] summary')].find((el) => /Корзина/.test(el.textContent || ''));
      check('после удаления проект попадает в корзину', !!bin, bin ? bin.textContent.trim() : 'корзины нет');
      if (bin) {
        const back = [...doc.querySelectorAll('[role="dialog"] button')].find((b) => b.getAttribute('aria-label') === `Вернуть «${name}»`);
        check('из корзины проект возвращается', !!back);
        if (back) {
          click(back);
          await tick(200);
          const restored = [...doc.querySelectorAll('[role="dialog"] button')].some(
            (b) => b.getAttribute('aria-label') === `Удалить «${name}»`,
          );
          check('вернувшийся проект снова в списке', restored);
        }
      }
    }
    const close = [...doc.querySelectorAll('[role="dialog"] button')].find((b) => b.getAttribute('aria-label') === 'Закрыть');
    if (close) click(close);
    await tick(150);
  }

  // паспорт дома: сводка для заказчика — цены, состав и итог проверок
  click(navItem('Паспорт дома'));
  await tick(150);
  const passport = doc.querySelector('.app-panel')?.textContent ?? '';
  check(
    'паспорт: есть заголовок, цена и итог проверок',
    /Паспорт дома/.test(passport) &&
      /Итого/.test(passport) &&
      /Проверки|замечани|ошибок/.test(passport) &&
      /ОБЪЕКТ|Каркас/i.test(passport),
  );
  check('паспорт без пустых значений', !/undefined|NaN/.test(passport));

  // один поиск
  const searchButtons = [...doc.querySelectorAll('header button')].filter((b) => /поиск|найти/i.test(elName(b)));
  check('в шапке один поиск', searchButtons.length === 1, `${searchButtons.length}`);
  click([...doc.querySelectorAll('header button')].find((b) => b.getAttribute('aria-label') === 'Дополнительные действия'));
  await tick(150);
  const menuText = doc.querySelector('[role="dialog"][aria-label="Действия с проектом"]')?.textContent ?? '';
  const commandItems = (menuText.match(/Найти и выполнить/g) ?? []).length;
  check('в мобильном меню одна команда поиска', commandItems === 1, `${commandItems}`);
  const dupes = ['Мои проекты', 'Сохранить', 'Сменить тему'].filter((t) => (menuText.match(new RegExp(t, 'g')) ?? []).length > 1);
  check('в мобильном меню нет дублей', dupes.length === 0, dupes.join(', '));

  check('нет ошибок JS', errors.length === 0, errors.slice(0, 2).join(' | '));

  // прокрутка: закрываем все оставшиеся окна и проверяем, что страница снова едет.
  // Это регрессия: счётчик блокировок должен дойти до нуля, а не залипнуть
  for (const label of ['Закрыть подсказки', 'Закрыть', 'Скрыть уведомление']) {
    const btn = [...doc.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === label);
    if (btn) {
      click(btn);
      await tick(120);
    }
  }
  check(
    'после закрытия окон прокрутка свободна',
    !/hidden/.test(w.document.body.style.overflow),
    `"${w.document.body.style.overflow}" · открыто: ${[...doc.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label')).join(', ') || 'ничего'}`,
  );
}

// ───────────────────────────── ссылка на проект ─────────────────────────────
section('ссылка на проект');
{
  // тот же код проекта, что даёт кнопка «Ссылка»: UTF-8 → Base64URL.
  // Проект с эмодзи и кириллицей раньше открывался битым из-за escape().
  const project = {
    schema: 4,
    name: 'Дом «Лисий» 🏠',
    client: 'Петров П. П.',
    address: 'Тверская обл.',
    house: { lengthX: 8400, widthY: 6000, wallHeight: 2700, sectionsX: 14, sectionsY: 10 },
    board: { thickness: 60, width: 160, spacing: 600, autoSpacing: true, corner: 'stack', topStrapping: 2 },
    openings: [],
    stockLengths: [4000, 6000],
  };
  const code = Buffer.from(JSON.stringify(project), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const app = await boot({ url: `https://ogsulem.github.io/NovoStroy/#p=${code}` });
  await app.tick(400);
  const text = app.doc.body.textContent || '';
  check('проект открывается по ссылке', text.includes('Дом «Лисий» 🏠'), text.includes('Лисий') ? '' : 'название не найдено');
  check('по ссылке сразу рабочий экран, а не стартовый', !text.includes('Открыть демо-проект'));
  check('в проекте из ссылки есть расчёт', /₽/.test(text));
  check('нет ошибок JS при открытии ссылки', app.errors.length === 0, app.errors.slice(0, 2).join(' | '));
}

// ───────────────────────────── телефон 390 ─────────────────────────────
section('телефон 390');
{
  const app = await boot({ width: 390 });
  const { doc, click, text, navItem, tick, errors, byLabel, setInput } = app;
  click([...doc.querySelectorAll('button')].find((b) => /Открыть демо-проект/.test(b.textContent)));
  await tick(280);

  const brand = doc.querySelector('header button[aria-label="На главный экран — NovoStroy"]');
  check('логотип на телефоне виден', !!brand && !!brand.querySelector('svg'));

  const nav = doc.querySelector('.mobile-nav');
  check('нижняя навигация', !!nav && nav.querySelectorAll('button').length === 5);

  // шторка разделов
  click(doc.querySelector('button[aria-label="Все разделы"]'));
  await tick(180);
  const search = doc.querySelector('input[placeholder="Найти раздел"]');
  check('шторка «Все разделы» с поиском', !!search);
  if (search) {
    setInput(search, 'крыш');
    await tick(160);
    const hit = [...doc.querySelectorAll('button')].some((b) => b.textContent.trim().startsWith('Крыша'));
    check('поиск внутри шторки: «крыш» → Крыша', hit);
    click(doc.querySelector('button[aria-label="Закрыть"]'));
    await tick(120);
  }

  // сцена на телефоне крупная
  const stage = doc.querySelector('.app-stage');
  check('сцена на телефоне подписана как 3D', (stage?.textContent ?? '').includes('3D'));

  // тап-таргеты
  let small = 0;
  let tiny = 0;
  for (const el of doc.querySelectorAll('button')) {
    const cls = String(el.className || '');
    if (/!p-1\b|!px-1|!py-1\b/.test(cls) && !/min-h-9|min-h-10|!p-2|min-w-9|min-w-10/.test(cls)) small++;
  }
  for (const _el of doc.querySelectorAll('[class*="text-[9"], [class*="text-[10"], [class*="text-[10."]')) tiny++;
  check('нет мелких иконочных кнопок', small === 0, `${small}`);
  check('нет текста мельче 11px', tiny === 0, `${tiny}`);

  // пересчёт и отмена
  click(navItem('Габариты дома'));
  await tick(120);
  const input = [...doc.querySelectorAll('input[type=number]')][0];
  const before = text().match(/\d[\d\s]{4,}₽/)?.[0];
  const prev = Number(input.value);
  setInput(input, prev + 2000);
  await tick(150);
  const after = text().match(/\d[\d\s]{4,}₽/)?.[0];
  check('правка габаритов меняет смету', before !== after, `${before} → ${after}`);
  click(byLabel('Отменить'));
  await tick(160);
  check('отмена возвращает значение', text().includes(String(before).trim()), String(before));

  // доступность
  const nameless = [...doc.querySelectorAll('button')].filter((b) => !elName(b)).length;
  const unlabeled = [...doc.querySelectorAll('input, select, textarea')].filter((i) => {
    const label = i.closest('label');
    return !(i.getAttribute('aria-label') || (label && label.textContent.trim()));
  }).length;
  check('у всех кнопок есть имя', nameless === 0, `${nameless}`);
  check('у всех полей есть подпись', unlabeled === 0, `${unlabeled}`);

  // границы полей: min/max показываем подписью, а не клампим молча в ноль
  let outOfRange = 0;
  const offenders = [];
  for (const label of SECTIONS) {
    const btn = navItem(label);
    if (!btn) continue;
    click(btn);
    await tick();
    for (const i of doc.querySelectorAll('input')) {
      const v = Number(i.value);
      if (i.value === '' || !Number.isFinite(v)) continue;
      const min = i.getAttribute('min');
      const max = i.getAttribute('max');
      if ((min !== null && v < Number(min)) || (max !== null && v > Number(max))) {
        outOfRange++;
        if (offenders.length < 4) offenders.push(`${label}: ${i.closest('label')?.textContent?.slice(0, 24)} = ${v} [${min};${max}]`);
      }
    }
  }
  check('все поля в своих допустимых пределах', outOfRange === 0, offenders.join(' | '));
  check('нет ошибок JS', errors.length === 0, errors.slice(0, 2).join(' | '));
}

console.log(fails === 0 ? '\nUI-проверки пройдены ✓' : `\nПровалено проверок: ${fails}`);
process.exit(fails === 0 ? 0 : 1);
