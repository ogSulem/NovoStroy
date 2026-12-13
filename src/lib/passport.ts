import type { Project } from './types';
import type { Computed } from './calc';
import { audit } from './audit';
import { fmt, money } from './cut';
import { battenSpec, roofGeometry } from './geometry';

/**
 * Паспорт дома — то, что заказчик и прораб читают первым.
 *
 * В приложении цифры живут по разным разделам: габариты в «Доме», R стены в
 * «Тепло и прочность», смета в «Стоимости». На согласовании нужен один лист:
 * что строим, из чего, какие проверки пройдены и сколько это стоит. Модуль
 * собирает такую сводку из готового расчёта — без второго источника правды,
 * поэтому цифры не могут разойтись с разделами.
 */

export interface PassportRow {
  label: string;
  value: string;
  /** подсказка: норматив или оговорка */
  note?: string;
}

export interface PassportGroup {
  key: 'object' | 'frame' | 'envelope' | 'roof' | 'floor' | 'foundation' | 'physics' | 'cost';
  title: string;
  rows: PassportRow[];
}

export interface Passport {
  groups: PassportGroup[];
  /** сводка проверок: сколько ошибок/замечаний и всё ли в норме */
  checks: { errors: number; warns: number; total: number; headline: string };
  /** цена за м² и итог — для строки «сколько стоит» */
  total: number;
  perM2: number;
}

const FOUNDATION_LABEL: Record<Project['foundation']['type'], string> = {
  piles: 'Сваи забивные',
  screw: 'Сваи винтовые',
  strip: 'Лента монолитная',
  usp: 'УШП — плита с утеплением',
  none: 'Без фундамента',
};

const DECK_LABEL: Record<Project['floor']['deck'], string> = {
  osb18: 'OSB-3 18 мм',
  osb22: 'OSB-3 22 мм',
  board: 'Доска пола 28 мм',
  none: 'без настила',
};

const COATING_LABEL: Record<Project['coating']['type'], string> = {
  metal: 'Металлочерепица',
  seam: 'Фальцевая кровля',
  shingle: 'Гибкая черепица',
  ondulin: 'Ондулин',
  none: 'Без покрытия',
};

const mm = (n: number) => `${fmt(Math.round(n))} мм`;

export function buildPassport(p: Project, c: Computed): Passport {
  const issues = audit(p, c);
  const errors = issues.filter((i) => i.level === 'error').length;
  const warns = issues.filter((i) => i.level === 'warn').length;
  const openings = p.openings.reduce((s, o) => s + o.bays, 0);
  const glazingPct = Math.round(c.thermal.glazingShare * 1000) / 10;
  const rg = roofGeometry(p.house, p.roof);

  const groups: PassportGroup[] = [
    {
      key: 'object',
      title: 'Объект',
      rows: [
        { label: 'Наименование', value: p.name || 'без названия' },
        { label: 'Заказчик', value: p.client || 'не указан' },
        { label: 'Адрес', value: p.address || 'не указан' },
        { label: 'Габариты по осям', value: `${fmt(p.house.lengthX)} × ${fmt(p.house.widthY)}`, note: 'мм' },
        {
          label: 'Площадь пола',
          value: `${fmt(c.totals.floorArea, 1)} м²`,
          note: p.floor.enabled ? 'по наружным осям' : 'без перекрытия пола',
        },
        { label: 'Высота стен', value: mm(p.house.wallHeight), note: 'от обвязки до обвязки' },
        { label: 'Проёмов', value: `${p.openings.length}`, note: `${openings} ${openings === 1 ? 'полоса' : 'полос'} сетки` },
        { label: 'Остекление фасада', value: `${fmt(glazingPct, 1)} %`, note: 'норма до 18 % для жилых' },
      ],
    },
    {
      key: 'frame',
      title: 'Каркас',
      rows: [
        {
          label: 'Стойки',
          value: `${p.board.thickness} × ${p.board.width} мм`,
          note: `шаг ${fmt(Math.round(c.frames[0]?.spacing ?? p.board.spacing))} мм`,
        },
        { label: 'Углы', value: p.board.corner === 'stack' ? 'тройная стойка' : 'две стойки вплотную' },
        { label: 'Обвязка', value: `${p.board.topStrapping} ${p.board.topStrapping === 1 ? 'доска' : 'доски'} сверху` },
        { label: 'Стоек всего', value: `${fmt(c.totals.studs)} шт` },
        { label: 'Сетка осей', value: `${p.house.sectionsX} × ${p.house.sectionsY}`, note: 'кратна шагу стоек' },
        ...(p.wallSheathing.enabled
          ? [
              {
                label: 'Обшивка',
                value: `${p.wallSheathing.thickness} мм`,
                note: `лист ${p.wallSheathing.short} × ${p.wallSheathing.long} мм`,
              },
            ]
          : [{ label: 'Обшивка', value: 'нет', note: 'жёсткость даёт только раскос' }]),
      ],
    },
    {
      key: 'envelope',
      title: 'Стена в разрезе',
      rows: [
        ...(p.insulation.enabled
          ? [
              {
                label: 'Утеплитель',
                value: `${p.insulation.thickness} мм`,
                note: `λ ${p.thermal.lambda} Вт/(м·К), полость ${p.board.width} мм`,
              },
            ]
          : [{ label: 'Утеплитель', value: 'нет', note: 'неотапливаемое строение' }]),
        { label: 'Ветрозащита', value: p.insulation.enabled ? 'диффузионная мембрана' : 'не требуется' },
        {
          label: 'Пароизоляция',
          value: p.thermal.vaporBarrier ? 'есть, изнутри' : 'нет',
          note: p.thermal.vaporBarrier ? 'обязательна для утеплённой стены' : 'риск намокания утеплителя',
        },
        { label: 'Приведённое R стены', value: `${fmt(c.thermal.rWall, 2)} м²·°С/Вт`, note: `норма ${c.thermal.req.wall}` },
        {
          label: 'Окно',
          value: `${fmt(c.thermal.rWindow, 2)} м²·°С/Вт`,
          note: `норма ${c.thermal.req.window} · ${p.frames === 'triple' ? 'двухкамерный' : 'однокамерный'} стеклопакет`,
        },
      ],
    },
    {
      key: 'roof',
      title: 'Кровля',
      rows: p.roof.enabled
        ? [
            { label: 'Скат', value: `${p.roof.slope}°`, note: `высота конька ${mm(rg.rise)}` },
            {
              label: 'Стропила',
              value: `${p.roof.rafterThickness} × ${p.roof.rafterHeight} мм`,
              note: `шаг ${p.roof.spacing} мм`,
            },
            { label: 'Покрытие', value: COATING_LABEL[p.coating.type] },
            { label: 'Площадь скатов', value: `${fmt(c.totals.roofArea, 1)} м²` },
            {
              label: 'Утепление кровли',
              value: p.insulation.enabled ? `${p.insulation.roofThickness} мм` : 'нет',
              note: p.insulation.enabled ? `R ${fmt(c.thermal.rRoof, 2)} при норме ${c.thermal.req.roof}` : undefined,
            },
            { label: 'Свес', value: `${p.roof.eaveOverhang} мм`, note: 'от стены до края ската' },
            {
              label: 'Свес по фронтону',
              value: `${p.roof.gableOverhang} мм`,
              note: 'под ветровые стропила и торцевую доску',
            },
            {
              label: 'Конёк',
              // длина конька с фронтонными свесами: по ней покупают коньковую планку
              value: `${fmt((p.roof.ridge === 'X' ? p.house.lengthX : p.house.widthY) / 1000 + (p.roof.gableOverhang * 2) / 1000, 2)} м`,
              note: p.roof.collars === 'none' ? 'без ригелей — висячие стропила' : 'ригели стягивают пары',
            },
            {
              label: 'Обрешётка',
              value: battenSpec(p.coating.type)
                ? `${battenSpec(p.coating.type)!.thickness}×${battenSpec(p.coating.type)!.width} мм, шаг ${battenSpec(p.coating.type)!.spacing} мм`
                : 'сплошной настил',
              note: battenSpec(p.coating.type) ? 'под покрытие, стык на стропиле' : 'под гибкую черепицу',
            },
          ]
        : [{ label: 'Кровля', value: 'не считается', note: 'включите в разделе «Крыша»' }],
    },
    {
      key: 'floor',
      title: 'Пол и фундамент',
      rows: [
        ...(p.floor.enabled
          ? [
              {
                label: 'Лаги',
                value: `${p.floor.joistThickness} × ${p.floor.joistHeight} мм`,
                note: `шаг ${p.floor.spacing} мм`,
              },
              { label: 'Настил', value: DECK_LABEL[p.floor.deck] },
              {
                label: 'Утепление пола',
                value: p.floor.insulation ? `${p.floor.insulationThickness} мм` : 'нет',
                note: p.floor.insulation ? `R ${fmt(c.thermal.rFloor, 2)}` : undefined,
              },
            ]
          : [{ label: 'Перекрытие пола', value: 'нет', note: 'пол не считается' }]),
        {
          label: 'Фундамент',
          value: FOUNDATION_LABEL[p.foundation.type],
          note: p.foundation.type === 'piles' || p.foundation.type === 'screw' ? `шаг ${p.foundation.pileSpacing} мм` : undefined,
        },
        { label: 'Глубина заложения', value: `${fmt(p.foundation.frostDepth, 2)} м`, note: 'не менее глубины промерзания' },
        ...(c.foundationInfo.piles > 0 ? [{ label: 'Свай', value: `${c.foundationInfo.piles} шт` }] : []),
      ],
    },
    {
      key: 'physics',
      title: 'Расчёт и проверки',
      rows: [
        { label: 'Вес конструкции', value: `${fmt(c.totals.weight / 1000, 2)} т`, note: `${fmt(c.totals.perM2Weight, 0)} кг/м²` },
        { label: 'Снег и ветер', value: `${p.loads.snowRegion} / ${p.loads.windRegion} район`, note: 'СП 20.13330' },
        {
          label: 'Стойки',
          value: `${Math.round(c.loads.stud.utilization * 100)} % загрузки`,
          note: `гибкость ${Math.round(c.loads.stud.slenderness)} при ${c.loads.stud.limitSlenderness}`,
        },
        ...(p.roof.enabled
          ? [
              {
                label: 'Стропила',
                value: `${Math.round(Math.max(c.loads.rafterStress / Math.max(1, c.loads.rafterAllow), c.loads.deflection / Math.max(1, c.loads.deflectionLimit)) * 100)} % загрузки`,
                note: `прогиб ${fmt(c.loads.deflection, 1)} из ${fmt(c.loads.deflectionLimit, 1)} мм`,
              },
            ]
          : []),
        ...(p.floor.enabled
          ? [
              {
                label: 'Лаги',
                value: `${Math.round(Math.max(c.loads.joistStress / Math.max(1, c.loads.joistAllow), c.loads.joistDeflection / Math.max(1, c.loads.joistLimit)) * 100)} % загрузки`,
                note: `прогиб ${fmt(c.loads.joistDeflection, 1)} из ${fmt(c.loads.joistLimit, 1)} мм`,
              },
            ]
          : []),
        ...(c.loads.pile.applicable
          ? [
              {
                label: 'Сваи',
                value: `${fmt(c.loads.pile.load, 1)} из ${fmt(c.loads.pile.allow, 1)} кН`,
                note: `${Math.round(c.loads.pile.utilization * 100)} % от допускаемой`,
              },
            ]
          : []),
        ...(c.thermal.heatYear > 0
          ? [
              {
                label: 'Отопление',
                value: `${fmt(c.thermal.heatYear / 1000, 1)} тыс. кВт·ч/год`,
                note: `${c.thermal.heatPerM2} кВт·ч/м² · котёл ${fmt(c.thermal.heatPower, 1)} кВт`,
              },
            ]
          : []),
        { label: 'Проверки', value: errors ? `${errors} ошибок` : warns ? `${warns} замечаний` : 'без замечаний' },
      ],
    },
    {
      key: 'cost',
      title: 'Стоимость',
      rows: [
        { label: 'Материалы и работы', value: money(c.cost.subtotal) },
        { label: 'Наценка', value: money(c.cost.margin), note: `${p.prices.marginPct} % от себестоимости` },
        { label: 'Итого', value: money(c.cost.total), note: `наценка ${p.prices.marginPct} % = ${money(c.cost.margin)}` },
        { label: 'Стоимость м²', value: money(c.cost.perM2), note: 'по площади пола' },
        ...(p.prices.budget > 0
          ? [
              {
                label: 'Бюджет заказчика',
                value: money(p.prices.budget),
                note:
                  c.cost.total <= p.prices.budget
                    ? `запас ${money(p.prices.budget - c.cost.total)}`
                    : `превышение ${money(c.cost.total - p.prices.budget)}`,
              },
            ]
          : []),
      ],
    },
  ];

  return {
    groups,
    checks: {
      errors,
      warns,
      total: issues.length,
      headline: errors ? `${errors} ошибок — строить рано` : warns ? `${warns} замечаний — можно строить с оговорками` : 'Проверки пройдены — можно строить',
    },
    total: c.cost.total,
    perM2: c.cost.perM2,
  };
}

/** Текст для буфера/письма: тот же паспорт без разметки. */
export function passportToText(p: Project, c: Computed): string {
  const doc = buildPassport(p, c);
  const lines: string[] = [`ПАСПОРТ ДОМА · ${p.name || 'без названия'}`, doc.checks.headline, ''];
  for (const g of doc.groups) {
    lines.push(`${g.title.toUpperCase()}`);
    for (const r of g.rows) lines.push(`  ${r.label}: ${r.value}${r.note ? ` (${r.note})` : ''}`);
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}
