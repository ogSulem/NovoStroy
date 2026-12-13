import type { Computed } from './calc';
import type { Project } from './types';

export interface ScopeLine {
  label: string;
  note: string;
}

export interface Scope {
  included: ScopeLine[];
  excluded: ScopeLine[];
}

/**
 * Граница сметы.
 *
 * Главный спор с заказчиком — «а окна входят?». Смета считается по каркасу,
 * обшивке, утеплителю, кровле, фундаменту и работам; окна, двери, инженерка
 * и отделка в неё не входят. Раньше это нигде не было написано, и менеджер
 * узнавал цену вопроса уже на объекте. Здесь — прямой список, собранный
 * из фактической конфигурации проекта, а не из шаблона.
 */
export function costScope(p: Project, c: Computed): Scope {
  const included: ScopeLine[] = [];
  const excluded: ScopeLine[] = [];

  included.push({
    label: 'Каркас и обвязка',
    note: `${c.totals.lumber} ${pluralBoards(c.totals.lumber)} ${p.board.thickness}×${p.board.width}, ${c.totals.volume.toFixed(2).replace('.', ',')} м³`,
  });
  if (p.foundation.type !== 'none') {
    const piles = c.foundationInfo?.piles ?? 0;
    included.push({
      label: p.foundation.type === 'strip' ? 'Ленточный фундамент' : 'Свайно-винтовой фундамент',
      note: piles > 0 ? `${piles} свай с оголовками` : 'бетон, арматура, опалубка',
    });
  } else {
    excluded.push({ label: 'Фундамент', note: 'в проекте выключен — считайте отдельно' });
  }
  if (p.floor.enabled) included.push({ label: 'Перекрытие и пол', note: `${Math.round(c.totals.floorArea)} м² по лагам` });
  if (p.wallSheathing.enabled) included.push({ label: 'Обшивка стен плитой', note: `${p.wallSheathing.thickness} мм, наружная` });
  if (p.innerSheathing.enabled) included.push({ label: 'Внутренняя обшивка', note: `${p.innerSheathing.thickness} мм` });
  if (p.insulation.enabled) {
    const wallIns = (p.frames === 'double' ? 1.6 : 1) * p.insulation.thickness;
    included.push({ label: 'Утеплитель', note: `стены ~${Math.round(wallIns)} мм, кровля ${p.insulation.roofThickness} мм` });
  }
  if (p.roof.enabled) {
    const coat = COAT[p.coating.type] ?? 'кровельное покрытие';
    included.push({ label: 'Кровля', note: `${coat}, стропила и обрешётка, ${Math.round(c.totals.roofArea)} м²` });
  } else {
    excluded.push({ label: 'Кровля', note: 'в проекте выключена' });
  }
  included.push({ label: 'Крепёж и расходники', note: 'гвозди, уголки, плёнки, пропитка' });
  included.push({ label: 'Работы по каркасу', note: 'сборка, обшивка, утепление, кровля' });
  if (p.prices.delivery > 0) included.push({ label: 'Доставка', note: 'на объект, в пределах города' });

  // окна и двери — самая частая позиция «а это в смете?»
  const openings = p.openings?.length ?? 0;
  excluded.push({
    label: 'Окна и двери',
    note: openings > 0 ? `проёмы в каркасе заложены (${openings}), заполнение — по выбору заказчика` : 'проёмы не заданы',
  });
  excluded.push({ label: 'Отделка', note: 'фасад, интерьер, полы — после сборки каркаса' });
  excluded.push({ label: 'Инженерия', note: 'электрика, сантехника, отопление, вентиляция' });
  excluded.push({ label: 'Наружные работы', note: 'крыльцо, терраса, водосточная система, отмостка' });
  excluded.push({ label: 'Проектная документация', note: 'раздел КМ/АР для разрешения — отдельный договор' });

  return { included, excluded };
}

const COAT: Record<string, string> = {
  metal: 'металлочерепица',
  soft: 'гибкая черепица',
  seam: 'фальцевая кровля',
  ondulin: 'ондулин',
  slate: 'шифер',
};

function pluralBoards(n: number) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return 'досок';
  if (b === 1) return 'доска';
  if (b >= 2 && b <= 4) return 'доски';
  return 'досок';
}

/** Текст для копирования в договор/КП. */
export function costScopeText(p: Project, c: Computed): string {
  const s = costScope(p, c);
  const lines = [
    `ГРАНИЦА СМЕТЫ — ${p.name || 'проект'}`,
    '',
    'ВХОДИТ:',
    ...s.included.map((x) => `• ${x.label} — ${x.note}`),
    '',
    'НЕ ВХОДИТ:',
    ...s.excluded.map((x) => `• ${x.label} — ${x.note}`),
  ];
  return lines.join('\n');
}
