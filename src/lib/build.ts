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
  // шага, и «0 деталей» на первом шаге выглядело бы ошибкой
  if (c.foundationInfo.piles > 0) {
    const map = acc.get('foundation') ?? new Map();
    const role = p.foundation.type === 'screw' ? 'свая винтовая' : 'свая забивная';
    const row = map.get(role) ?? { count: 0, totalLength: 0, sections: new Set<string>(), volume: 0 };
    row.count = c.foundationInfo.piles;
    row.sections.add(`${p.foundation.pileSpacing} мм шаг`);
    map.set(role, row);
    acc.set('foundation', map);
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
