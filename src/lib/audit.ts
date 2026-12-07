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
/** Русское склонение после числа: 1 лист, 2 листа, 5 листов. */
function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export function audit(p: Project, c: Computed): Issue[] {
  const out: Issue[] = [];
  const t = p.board.thickness;
  const w = p.board.width;
  const H = p.house.wallHeight;
  const hx = p.house.lengthX / p.house.sectionsX;
  const hy = p.house.widthY / p.house.sectionsY;

  // Шаг стоек: важно не «одинаково по осям», а не реже проектного.
  // Разный шаг по стенам — норма (стены считаются отдельно), а вот стойки
  // реже расчётного шага — потеря несущей способности.
  const nominal = Math.max(200, p.board.spacing);
  const worst = Math.max(hx, hy);
  if (worst > nominal * 1.05 + 1) {
    out.push({
      level: 'warn',
      title: 'Стойки стоят реже проектного шага',
      detail: `По X — ${Math.round(hx)} мм, по Y — ${Math.round(hy)} мм при шаге ${Math.round(nominal)} мм: обшивка и утеплитель лягут с зазорами.`,
      fix: 'Добавьте секции по этой оси или увеличьте шаг в сечении каркаса — цифры должны совпасть.',
    });
  } else if (Math.abs(hx - hy) <= 1) {
    out.push({
      level: 'ok',
      title: 'Сетка кратна шагу стоек',
      detail: `Шаг ${Math.round(hx)} мм по обеим осям — проёмы и перемычки встают без подрезки.`,
    });
  } else {
    out.push({
      level: 'ok',
      title: 'Стойки встают по проектной сетке',
      detail: `По X — ${Math.round(hx)} мм, по Y — ${Math.round(hy)} мм при проектном шаге ${Math.round(nominal)} мм. Разный шаг по стенам допустим.`,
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
    if (r.x < Math.max(2 * t, 100)) {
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
    if (r.w > 2400) {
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

  // проёмы на одной стене не должны пересекаться
  for (const wall of ['A', 'B', 'C', 'D'] as const) {
    const f = c.frames.find((x) => x.id === wall);
    if (!f) continue;
    const rects = p.openings
      .filter((o) => o.wall === wall)
      .map((o) => ({ id: o.id, kind: o.kind, r: openingRect(o, f) }));
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i].r;
        const b = rects[j].r;
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapZ = Math.min(a.z + a.h, b.z + b.h) - Math.max(a.z, b.z);
        if (overlapX > 20 && overlapZ > 20) {
          out.push({
            level: 'error',
            title: `Проёмы накладываются — стена ${wall}`,
            detail: `Два проёма перекрываются на ${Math.round(overlapX)} × ${Math.round(overlapZ)} мм. Каркас в этом месте не собрать.`,
            fix: 'Разведите проёмы по линиям сетки или уменьшите ширину.',
          });
        }
      }
    }
  }

  // бюджет
  if (p.prices.budget > 0 && c.cost.total > p.prices.budget) {
    out.push({
      level: 'warn',
      title: 'Смета выходит за бюджет',
      detail: `Итог ${Math.round(c.cost.total).toLocaleString('ru-RU')} ₽ против бюджета ${p.prices.budget.toLocaleString('ru-RU')} ₽ (+${Math.round(((c.cost.total - p.prices.budget) / p.prices.budget) * 100)}%).`,
      fix: 'Откройте «Варианты» — там экономный набор с меньшим шагом стоек и тонкой обшивкой.',
    });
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
      detail: `При листе ${p.wallSheathing.short} мм на стену уйдёт ${Math.ceil(modX)} ${plural(Math.ceil(modX), 'лист', 'листа', 'листов')} с подрезкой — заложите запас 5–8%.`,
    });
  }

  // stock length
  const maxStock = Math.max(...p.stockLengths);
  const longest = c.members.filter((m) => m.lumber);
  const maxPiece = longest.length ? Math.max(...longest.map((m) => m.lumber!.length)) : 0;
  if (maxPiece > maxStock) {
    // считать надо именно сращиваемые детали (они уже нарезаны на сегменты),
    // иначе в тексте выходило «0 дет. длиннее 6000 мм» — цифра, которая пугает
    // и противоречит сама себе
    const longOnes = c.cuts.reduce(
      (s, g) => s + (g.spliced ?? []).reduce((x, o) => x + o.count, 0),
      0,
    );
    out.push({
      level: 'warn',
      title: 'Есть длинномеры — нужно сращивание',
      detail: `${longOnes} ${plural(longOnes, 'деталь', 'детали', 'деталей')} длиннее ${maxStock} мм (самая длинная — ${Math.round(maxPiece)} мм): обвязка и прогон идут составными по стойкам.`,
      fix: 'Это норма для длинных стен: стык ставьте над стойкой, добавляйте накладки 600–1000 мм.',
    });
  }

  // теплотехника
  if (c.thermal.rWall < c.thermal.req.wall) {
    out.push({
      level: 'warn',
      title: 'Стена не дотягивает до норматива по теплу',
      detail: `R = ${c.thermal.rWall.toFixed(2)} против ${c.thermal.req.wall} для ${p.thermal.region}. Вырастут счета на отопление и риск конденсата.`,
      fix: 'Увеличьте толщину утеплителя или ширину стойки (200 мм вместо 160).',
    });
  } else {
    out.push({
      level: 'ok',
      title: 'Теплотехника стены в норме',
      detail: `R = ${c.thermal.rWall.toFixed(2)} м²·К/Вт при норме ${c.thermal.req.wall} для ${p.thermal.region}.`,
    });
  }

  // теплотехника кровли: утеплённая кровля — половина теплопотерь дома
  if (p.roof.enabled && p.insulation.enabled) {
    if (c.thermal.rRoof < c.thermal.req.roof) {
      out.push({
        level: 'warn',
        title: 'Кровля не дотягивает до норматива по теплу',
        detail: `R = ${c.thermal.rRoof.toFixed(2)} против ${c.thermal.req.roof} для ${p.thermal.region}: тёплый воздух уходит через скат, на подшивке выпадает конденсат.`,
        fix: 'Увеличьте высоту стропила и заполните его утеплителем целиком — на 12×8 это +30–50 тыс. ₽ к смете и заметная экономия на отоплении.',
      });
    } else {
      out.push({
        level: 'ok',
        title: 'Теплотехника кровли в норме',
        detail: `R = ${c.thermal.rRoof.toFixed(2)} м²·К/Вт при норме ${c.thermal.req.roof} для ${p.thermal.region}.`,
      });
    }
  }

  // прочность
  if (p.roof.enabled && !c.loads.raftersOk) {
    out.push({
      level: 'error',
      title: 'Стропила не проходят по прочности/прогибу',
      detail: `Напряжение ${c.loads.rafterStress.toFixed(1)} МПа (допустимо ${c.loads.rafterAllow}), прогиб ${c.loads.deflection.toFixed(1)} мм при лимите ${c.loads.deflectionLimit.toFixed(1)} мм.`,
      fix: 'Увеличьте высоту стропила, уменьшите шаг или пролёт (ригели).',
    });
  }
  if (p.floor.enabled && !c.loads.joistsOk) {
    out.push({
      level: 'error',
      title: 'Лаги пола не проходят по прогибу',
      detail: `Прогиб ${c.loads.joistDeflection.toFixed(1)} мм при лимите ${c.loads.joistLimit.toFixed(1)} мм. Пол будет «играть» под мебелью.`,
      fix: 'Добавьте прогон по центру, увеличьте сечение лаг или уменьшите шаг.',
    });
  }

  // запас по сечению: подсказываем, где можно сэкономить
  if (p.roof.enabled && c.loads.raftersOk) {
    const util = Math.max(
      c.loads.rafterStress / Math.max(1, c.loads.rafterAllow),
      c.loads.deflection / Math.max(1, c.loads.deflectionLimit),
    );
    if (util > 0.95) {
      out.push({
        level: 'info',
        title: 'Стропила на пределе',
        detail: `Загрузка ${Math.round(util * 100)}% от допускаемой. Запас почти нулевой — при снегопаде лучше иметь больше.`,
        fix: 'Поднимите сечение стропила на ступень или уменьшите шаг до 600 мм.',
      });
    } else if (util < 0.55) {
      out.push({
        level: 'info',
        title: 'Стропила с большим запасом',
        detail: `Загрузка всего ${Math.round(util * 100)}% — сечение можно уменьшить и сэкономить на пиломатериале.`,
        fix: `Попробуйте ${p.roof.rafterThickness}×${Math.max(100, p.roof.rafterHeight - 40)} мм: пересчёт мгновенный.`,
      });
    }
  }
  if (p.floor.enabled && c.loads.joistsOk) {
    const util = Math.max(
      c.loads.joistStress / Math.max(1, c.loads.joistAllow),
      c.loads.joistDeflection / Math.max(1, c.loads.joistLimit),
    );
    if (util > 0.95) {
      out.push({
        level: 'info',
        title: 'Лаги на пределе по прогибу',
        detail: `Загрузка ${Math.round(util * 100)}%. Пол будет пружинить под тяжёлой мебелью.`,
        fix: 'Прогон по центру, сечение выше или шаг 400–500 мм.',
      });
    }
  }

  // склад
  if (p.stockLengths.length === 1) {
    out.push({
      level: 'info',
      title: 'Одна длина доски на складе',
      detail: 'Добавьте 4 м и 3 м — раскрой подберёт комбинацию с меньшим отходом и дешевле.',
    });
  }

  if (!out.some((i) => i.level === 'error' || i.level === 'warn')) {
    out.push({
      level: 'ok',
      title: 'Всё сходится',
      detail: 'Проверки геометрии, проёмов и кровли пройдены. Можно резать.',
    });
  }

  const rank: Record<Issue['level'], number> = { error: 0, warn: 1, info: 2, ok: 3 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
