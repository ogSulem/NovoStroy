import type { Project } from './types';
import type { Computed } from './calc';
import { plural } from './plural';

/**
 * Лист сборки: раскрой и ведомость отвечают «что купить», но не «в каком
 * порядке ставить». Бригада собирает каркасник всегда в одном порядке:
 * фундамент → перекрытие → стены → стропила → обшивка. Модуль группирует
 * детали по узлам, суммирует длины и считает объём, чтобы панель и PDF-отчёт
 * давали реальный план работ с цифрами, а не общие слова.
 */

export type BuildStage = 'foundation' | 'floor' | 'walls' | 'roof';

export interface BuildGroup {
  key: BuildStage;
  title: string;
  /** что делают на этом шаге — короткая инструкция прорабу */
  note: string;
  /** строки «элемент — количество и длина» */
  rows: { role: string; count: number; totalLength: number; sections: string }[];
  pieces: number;
  volume: number;
}

/**
 * Памятка по каждому типу детали: где ставится, чем крепится, на что смотреть.
 * Бригада читает лист сборки без прораба — значит, строка должна отвечать
 * не только «сколько», но и «как».
 */
export const ROLE_TIPS: Record<string, string> = {
  'обвязка': 'Лежень на фундамент/перекрытие. Стыки — только над опорой, внахлёст не клеить; крепление анкерами или ершёными гвоздями.',
  'стойка': 'Шаг по проекту, на обвязку — гвозди 2×90 или уголок. Вертикальность по уровню, временные раскосы до обшивки.',
  'стойка проёма': 'Двойная стойка по краю проёма, крепится к обвязкам и перемычке. Проём не «дышит» после обшивки.',
  'подоконная': 'Короткая стойка под окном. Заполняется утеплителем как стена, не оставлять пустоту.',
  'перемычка': 'Над проёмом на стойки проёма, опирание не меньше 100 мм с каждой стороны.',
  'подоконник': 'Опорный брус под окном, держит подоконные стойки. Горизонт проверяется по уровню.',
  'угол': 'Стойки угла ставятся сдвоенными, обшивка заходит на обе плоскости. Это место мостика холода — утеплитель без щелей.',
  'обрешётка':
    'Доска поперёк стропил под покрытие. Шаг — по модулю покрытия (металл 350, ондулин 450, фальц 500). Стык доски — на стропиле, вразбежку по скатам.',
  'ветровое стропило':
    'Крайнее стропило по фронтонному свесу: держит торцевую доску и карнизный узел. Встаёт в одну плоскость с рядовыми, шаг тот же.',
  'стропило': 'Пары по шаблону, низ — на мауэрлат через опорный брус, верх — в конёк. Ветровые связи через одну пару.',
  'балка / лага': 'На обвязку или прогон, шаг по проекту. Прогиб проверен расчётом — не увеличивайте пролёт «на глаз».',
  'ригель': 'Стягивает стропильные пары, ставится после выставления конька. Без ригеля стропило работает на излом.',
  'конёк': 'Стык стропил, крепление на коньковый брус или внахлёст с накладкой. Ветровые связи через одну пару.',
  'стойка прогона':
    'Столбик под прогон перекрытия: 100×100, на подушку ниже промерзания. Верх — строго в уровень низа прогона, без зазоров и подкладок.',
  'стойка под конёк':
    'Вертикальная стойка под коньковый прогон — строго под стыком сегментов конька, пятой на затяжку. Верх — в уровень низа прогона, без зазоров; прогон 8–12 м без такой опоры прогибается вместе со стропилами.',
  'обвязка окна': 'Коробка проёма: косяки, подоконник и верхняя планка. Ставится после стойки проёма, до стеклопакета.',
  'полотно двери': 'Дверное полотно вешается после обшивки: зазор 3 мм по периметру, крепление в стойку проёма, не в обшивку.',
  'блок': 'Короткий заполняющий отрезок между стойками или лагами. Режется из остатков — не тяните новую доску.',
  'прогон': 'Несущий прогон по центру или под стык лаг. Опирание на стойки/сваю, стык — строго над опорой.',
  'свая под плиту УШП':
    'Сваи под утеплённую шведскую плиту: отметки по лазеру, плита заливается после нивелировки оголовков.',
  'лента: бетон':
    'Бетон и арматура ленты: подошва ниже глубины промерзания, опалубка по осям, арматура в два пояса.',
  'свая винтовая': 'Заглубление ниже промерзания, отметки по лазеру, отклонение по вертикали не больше 2°. Оголовки после нивелировки.',
  'свая забивная': 'Заглубление ниже промерзания, отметки по лазеру, отклонение по вертикали не больше 2°. Оголовки после нивелировки.',
};

/** Памятка по роли; для неизвестных ролей — общий безопасный текст. */
export function roleTip(role: string): string | undefined {
  // роли приходят с пометкой стыка: «балка / лага (стык 1/2)» — памятка та же
  const clean = role.replace(/\s*\(.*\)$/, '').trim();
  if (ROLE_TIPS[clean]) return ROLE_TIPS[clean];
  const key = Object.keys(ROLE_TIPS).find((k) => clean.startsWith(k.split(' ')[0]));
  return key ? ROLE_TIPS[key] : undefined;
}

const STAGE_META: Record<BuildStage, { title: string; note: string; order: number }> = {
  foundation: {
    title: '1. Фундамент и обвязка',
    note: 'Разметить оси, выставить сваи или ленту по плану, проверить диагонали и отметки.',
    order: 0,
  },
  floor: {
    title: '2. Перекрытие пола',
    note: 'Обвязка по фундаменту, лаги с шагом из проекта, прогон по центру, черновой настил.',
    order: 1,
  },
  walls: {
    title: '3. Стены и проёмы',
    note: 'Собрать секции на площадке, поднять, выставить по осям, усилить проёмы стойками и перемычками.',
    order: 2,
  },
  roof: {
    title: '4. Кровля',
    note: 'Стропила парами, конёк, ригели, карнизные свесы, затем обрешётка и покрытие.',
    order: 3,
  },
};

/** Сколько и каких деталей уходит на каждый шаг — из готового раскроя. */
export function buildSheet(p: Project, c: Computed): BuildGroup[] {
  const acc = new Map<BuildStage, Map<string, { count: number; totalLength: number; sections: Set<string>; volume: number }>>();

  // Детали берём из раскроя: там уже учтены сегменты длинномеров и реальные
  // доски, поэтому «на стены уйдёт 128 досок» — правда, а не прикидка.
  for (const g of c.cuts) {
    for (const b of g.boards) {
      for (const cut of b.cuts) {
        const stage: BuildStage =
          cut.piece?.stage === 'foundation' ? 'foundation' : cut.piece?.stage === 'floor' ? 'floor' : cut.piece?.stage === 'roof' ? 'roof' : 'walls';
        const map = acc.get(stage) ?? new Map();
        const role = cut.role || 'деталь';
        const row = map.get(role) ?? { count: 0, totalLength: 0, sections: new Set<string>(), volume: 0 };
        row.count += 1;
        row.totalLength += cut.len;
        row.sections.add(`${g.section.thickness}×${g.section.width}`);
        row.volume += (cut.len * g.section.thickness * g.section.width) / 1e9;
        map.set(role, row);
        acc.set(stage, map);
      }
    }
  }

  // фундамент считаем даже без пиломатериала: сваи и бетон — тоже позиции
  // шага, и «0 деталей» на первом шаге выглядело бы ошибкой.
  // Свайный и столбчатый фундамент — это сваи; у ленты и УШП свай нет, там
  // в лист идут бетон и арматура, и раньше шаг 1 оставался пустым.
  {
    const map = acc.get('foundation') ?? new Map();
    const addRow = (role: string, count: number, section: string) => {
      if (count <= 0) return;
      const row = map.get(role) ?? { count: 0, totalLength: 0, sections: new Set<string>(), volume: 0 };
      row.count = count;
      row.sections.add(section);
      map.set(role, row);
    };
    if (c.foundationInfo.piles > 0) {
      const role =
        p.foundation.type === 'screw'
          ? 'свая винтовая'
          : p.foundation.type === 'usp'
            ? 'свая под плиту УШП'
            : 'свая забивная';
      addRow(role, c.foundationInfo.piles, `${p.foundation.pileSpacing} мм шаг`);
    } else if (p.foundation.type === 'strip') {
      addRow('лента: бетон', 1, `${c.foundationInfo.volumeConcrete.toFixed(2)} м³ · ${(c.foundationInfo.length / 1000).toFixed(1)} м`);
    } else if (p.foundation.type === 'usp') {
      // УШП — плита по всей площади: бетон и утеплитель под стяжку
      addRow('плита УШП: бетон', 1, `${((p.house.lengthX * p.house.widthY) / 1e6 * 0.12).toFixed(2)} м³ на 120 мм`);
    }
    if (map.size) acc.set('foundation', map);
  }

  return [...acc.entries()]
    .sort((a, b) => STAGE_META[a[0]].order - STAGE_META[b[0]].order)
    .map(([key, map], index) => {
      const rows = [...map.entries()]
        .map(([role, v]) => ({
          role,
          count: v.count,
          totalLength: v.totalLength,
          sections: [...v.sections].join(' / '),
        }))
        .sort((a, b) => b.count - a.count || a.role.localeCompare(b.role, 'ru'));
      return {
        key,
        // нумерация сквозная: если фундамент без пиломатериала, «3. Стены»
        // не должно превращаться в «4. Стены» или прыгать через шаг
        title: STAGE_META[key].title.replace(/^\d+\./, `${index + 1}.`),
        note: STAGE_META[key].note,
        rows,
        pieces: rows.reduce((s, r) => s + r.count, 0),
        volume: [...map.values()].reduce((s, v) => s + v.volume, 0),
      };
    });
}

/** Текстовая версия листа сборки — для печати и пересылки бригаде. */
export function buildSheetText(p: Project, c: Computed): string {
  const groups = buildSheet(p, c);
  const lines = [`ЛИСТ СБОРКИ · ${p.name || 'без названия'}`, `${p.house.lengthX} × ${p.house.widthY} мм, высота стен ${p.house.wallHeight} мм`, ''];
  for (const g of groups) {
    lines.push(g.title);
    lines.push(`  ${g.note}`);
    for (const r of g.rows) {
      lines.push(
        `  ${r.role} — ${r.count} ${plural(r.count, 'шт', 'шт', 'шт')} · ${(r.totalLength / 1000).toFixed(1)} м · ${r.sections}`,
      );
      const tip = roleTip(r.role);
      if (tip) lines.push(`      ${tip}`);
    }
    lines.push(`  Итого: ${g.pieces} деталей, ${g.volume.toFixed(2)} м³`, '');
  }
  return lines.join('\n').trimEnd();
}

/**
 * Обрезки для бригады: мастеру нужен не «отход 12 %», а сколько остатков
 * какой длины лежит на площадке — из них режут мелочь, не бегая за доской.
 */
export function leftoverText(project: Project, c: Computed): string {
  const MIN = 300;
  const rests: number[] = [];
  for (const g of c.cuts) for (const b of g.boards) {
    const rest = b.stock - b.used;
    if (rest >= MIN) rests.push(rest);
  }
  if (rests.length === 0) return '';
  const buckets = [
    { from: 1500, to: Infinity, label: 'от 1500 мм', use: 'перемычки, укосины' },
    { from: 800, to: 1500, label: '800–1500 мм', use: 'обрешётка, подкладки' },
    { from: MIN, to: 800, label: '300–800 мм', use: 'клинья, подпорки' },
  ].map((b) => {
    const items = rests.filter((r) => r >= b.from && r < b.to);
    return { ...b, count: items.length, total: items.reduce((s, r) => s + r, 0) };
  });
  const total = rests.reduce((s, r) => s + r, 0);
  return [
    `ОСТАТКИ ДОСКИ — ${project.name || 'проект'}`,
    `Годных обрезков: ${rests.length} шт, ${(total / 1000).toFixed(1)} м.`,
    ...buckets.filter((b) => b.count > 0).map((b) => `• ${b.label}: ${b.count} шт, ${(b.total / 1000).toFixed(1)} м — ${b.use}`),
    'Короче 300 мм — в дрова, не храните.',
  ].join('\n');
}
