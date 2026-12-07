import type { Project } from './types';
import type { Computed } from './calc';
import { openingRect } from './geometry';

export interface Issue {
  level: 'error' | 'warn' | 'info' | 'ok';
  title: string;
  detail: string;
  fix?: string;
}

/** Engineering checks a foreman would actually run before cutting. */
export function audit(p: Project, c: Computed): Issue[] {
  const out: Issue[] = [];
  const t = p.board.thickness;
  const w = p.board.width;
  const H = p.house.wallHeight;
  const hx = p.house.lengthX / p.house.sectionsX;
  const hy = p.house.widthY / p.house.sectionsY;

  // spacing consistency
  if (Math.abs(hx - hy) > 1) {
    out.push({
      level: 'warn',
      title: 'Шаг стоек по X и Y не совпадает',
      detail: `По X — ${hx.toFixed(1)} мм, по Y — ${hy.toFixed(1)} мм. На углах и в местах примыканий шаг разойдётся.`,
      fix: 'Выровняйте секции, чтобы шаг был одинаковым по обеим осям.',
    });
  } else {
    out.push({
      level: 'ok',
      title: 'Сетка кратна шагу стоек',
      detail: `Шаг ${hx.toFixed(0)} мм по обеим осям — проёмы и перемычки встают без подрезки.`,
    });
  }

  // insulation vs stud width
  if (p.insulation.enabled) {
    if (p.insulation.thickness > w - 10) {
      out.push({
        level: 'warn',
        title: 'Утеплитель толще стойки',
        detail: `Плита ${p.insulation.thickness} мм не влезает в стойку ${w} мм — нужен контробрешёточный слой или перекрёстное утепление.`,
      });
    } else {
      out.push({
        level: 'ok',
        title: 'Утеплитель подходит к каркасу',
        detail: `${p.insulation.thickness} мм в стойке ${w} мм — запас ${w - p.insulation.thickness} мм на вентиляцию.`,
      });
    }
  }

  // stud slenderness
  const slenderness = H / Math.min(t, w);
  if (slenderness > 60) {
    out.push({
      level: 'warn',
      title: 'Стойки слишком гибкие',
      detail: `Отношение высоты к сечению ${slenderness.toFixed(0)} при высоте ${H} мм. Нужны распорки или большее сечение.`,
    });
  }

  // openings checks
  for (const o of p.openings) {
    const f = c.frames.find((x) => x.id === o.wall);
    if (!f) continue;
    const r = openingRect(o, f);
    if (r.x < t * 2) {
      out.push({
        level: 'warn',
        title: `Проём впритык к углу — стена ${o.wall}`,
        detail: `До угла ${Math.round(r.x)} мм. Стойка проёма и угол наложатся, обвязка ослабнет.`,
        fix: 'Сдвиньте проём на 1–2 линии от угла.',
      });
    }
    if (r.x + r.w > f.length - t * 2) {
      out.push({
        level: 'warn',
        title: `Проём выходит за стену — стена ${o.wall}`,
        detail: 'Правый край проёма ближе двух толщин доски к углу.',
      });
    }
    if (r.w > t * 40) {
      out.push({
        level: 'warn',
        title: `Широкий проём ${Math.round(r.w)} мм`,
        detail: 'Для пролёта больше 2,4 м нужна усиленная перемычка (ЛВЛ / сдвоенный брус) и расчёт.',
      });
    }
    if (o.kind !== 'window' && r.z > 40) {
      out.push({
        level: 'info',
        title: `Порог ${Math.round(r.z)} мм у прохода`,
        detail: `Дверь/ворота на стене ${o.wall} поднята над полом — учтите пандус или порог.`,
      });
    }
  }

  // roof checks
  if (p.roof.enabled) {
    const slope = p.roof.slope;
    if (slope < 18) {
      out.push({
        level: 'warn',
        title: 'Малый уклон кровли',
        detail: `${slope}° — под гибкую черепицу/металл нужен сплошной настил и усиленная гидроизоляция.`,
      });
    }
    const span = p.roof.ridge === 'X' ? p.house.widthY : p.house.lengthX;
    if (span / 2 > 5000 && p.roof.collars === 'none') {
      out.push({
        level: 'warn',
        title: 'Пролёт без ригелей',
        detail: 'Половина пролёта больше 5 м при отключённых ригелях — стропила получат большой распор.',
      });
    }
    if (p.roof.eaveOverhang < 300) {
      out.push({
        level: 'info',
        title: 'Короткий свес',
        detail: `${p.roof.eaveOverhang} мм — фасад будет мокнуть. Для наших широт комфортно 400–600 мм.`,
      });
    }
  }

  // sheet module
  const modX = p.wallSheathing.enabled ? p.house.lengthX / p.wallSheathing.short : 0;
  if (p.wallSheathing.enabled && Math.abs(modX - Math.round(modX)) > 0.02) {
    out.push({
      level: 'info',
      title: 'Длина стены не кратна листу',
      detail: `При листе ${p.wallSheathing.short} мм на стену уйдёт ${Math.ceil(modX)} листов с подрезкой — заложите запас 5–8%.`,
    });
  }

  // stock length
  const maxPiece = Math.max(...c.members.filter((m) => m.lumber).map((m) => m.lumber!.length));
  if (maxPiece > p.board.stockLength && maxPiece < 12000) {
    out.push({
      level: 'warn',
      title: 'Детали длиннее закупленной доски',
      detail: `Самая длинная деталь ${Math.round(maxPiece)} мм при доске ${p.board.stockLength} мм — нужна доска длиннее или сращивание.`,
      fix: 'Увеличьте длину доски или уменьшите габариты/уклон.',
    });
  }

  if (!out.some((i) => i.level === 'error' || i.level === 'warn')) {
    out.push({
      level: 'ok',
      title: 'Всё сходится',
      detail: 'Проверки геометрии, проёмов и кровли пройдены. Можно резать.',
    });
  }

  return out;
}
