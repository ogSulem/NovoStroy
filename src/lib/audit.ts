import type { Project } from './types';
import { plural } from './plural';
import type { Computed } from './calc';
import { openingRect } from './geometry';
import { COATING_LABEL } from './calc';

export interface Issue {
  level: 'error' | 'warn' | 'info' | 'ok';
  title: string;
  detail: string;
  fix?: string;
}

/** Engineering checks a foreman would actually run before cutting. */
export function audit(p: Project, c: Computed): Issue[] {
  const out: Issue[] = [];
  // предупреждения самого расчёта (поле задано, но принято другое значение)
  const t = p.board.thickness;
  const w = p.board.width;
  const hx = p.house.lengthX / p.house.sectionsX;
  const hy = p.house.widthY / p.house.sectionsY;

  // Шаг стоек: важно не «одинаково по осям», а не реже проектного.
  // Разный шаг по стенам — норма (стены считаются отдельно), а вот стойки
  // реже расчётного шага — потеря несущей способности. При авто-шаге опорой
  // служит шаг раскладки (p.board.spacing пересчитывается под секции только
  // в computeProject и в normalizeProject остаётся прежним).
  const nominal = Math.max(200, p.board.autoSpacing ? Math.max(hx, hy) : p.board.spacing);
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

  // утеплитель против полости каркаса: плита подрезается по ширине стойки,
  // поэтому допустимо полное заполнение — важен только перебор по толщине
  if (p.insulation.enabled) {
    if (p.insulation.thickness > w) {
      out.push({
        level: 'warn',
        title: 'Утеплитель толще стойки',
        detail: `Плита ${p.insulation.thickness} мм не влезает в полость ${w} мм: в расчёт R и в смету идёт только ${w} мм, остальное — деньги на ветер. Нужен контробрешёточный слой или перекрёстное утепление.`,
        fix: `Поставьте ${w} мм (полное заполнение) или добавьте перекрёстные 50 мм снаружи — второй вариант теплее при той же толщине стены.`,
      });
    } else {
      const gap = w - p.insulation.thickness;
      out.push({
        level: 'ok',
        title: 'Утеплитель заполняет полость',
        detail:
          gap === 0
            ? `${p.insulation.thickness} мм заполняют стойку ${w} мм целиком — мостика холода по полости нет.`
            : `${p.insulation.thickness} мм в полости ${w} мм: остаётся ${gap} мм воздушного зазора, он учтён в расчёте как дополнительное сопротивление.`,
      });
    }
  }

  // утеплитель кровли против стропила: между плитой и обшивкой нужен вентзазор
  if (p.insulation.enabled && p.roof.enabled && p.insulation.roofThickness > p.roof.rafterHeight - 20) {
    out.push({
      level: 'warn',
      title: 'Утеплитель кровли не оставляет вентзазор',
      detail: `Плита ${p.insulation.roofThickness} мм в стропиле ${p.roof.rafterHeight} мм: на вентзазор остаётся ${p.roof.rafterHeight - p.insulation.roofThickness} мм при нужных 20 мм — настил будет намокать изнутри.`,
      fix: `Поставьте ${Math.max(50, p.roof.rafterHeight - 20)} мм утеплителя или поднимите стропило до ${p.insulation.roofThickness + 20} мм.`,
    });
  }

  // утеплитель пола против лаги: та же логика, что для стены — плита не должна
  // быть толще полости, иначе низ лаги промёрзнет и R не вырастет
  if (p.insulation.enabled && p.floor.enabled && p.floor.insulation && p.floor.insulationThickness > p.floor.joistHeight) {
    out.push({
      level: 'warn',
      title: 'Утеплитель пола толще лаги',
      detail: `Плита ${p.floor.insulationThickness} мм в лаге ${p.floor.joistHeight} мм: запас сверх сечения не работает, R пола не растёт.`,
      fix: `Поставьте ${p.floor.joistHeight} мм или поднимите лагу — расчёт R пола сразу покажет эффект.`,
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
        title: o.kind === 'gate' ? `Широкий проезд ${Math.round(r.w)} мм` : `Широкий проём ${Math.round(r.w)} мм`,
        detail:
          o.kind === 'gate'
            ? 'Проезд шире 2,4 м: перемычка работает как балка на изгиб — нужен ЛВЛ или сдвоенная доска с расчётом, а стойки по бокам — на сдвоенных досках.'
            : 'Для пролёта больше 2,4 м нужна усиленная перемычка (ЛВЛ / сдвоенный брус) и расчёт.',
        fix: 'Сократите проём до 2,4 м либо поставьте усиленную перемычку и проверьте прогиб по СП 64.13330.',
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

  // СП 31-105-2002 п. 4.2.1: площадь проёмов в каждой несущей стене — до 30 %.
  // Считаем пофакторно по каждой стене, а не по фасаду целиком: одна стена
  // со стеклянной «витриной» — это потеря несущей способности и продувание,
  // даже если общий процент остекления в норме.
  for (const f of c.frames) {
    const list = p.openings.filter((o) => o.wall === f.id);
    if (!list.length) continue;
    const gross = (f.length * (p.house.wallHeight + 400)) / 1e6; // с запасом на фронтон
    const area = list.reduce((s2, o) => {
      const r = openingRect(o, f);
      return s2 + (r.w * r.h) / 1e6;
    }, 0);
    const share = gross > 0 ? area / gross : 0;
    // 31 % из-за округления — это норма; замечание только при заметном перерасходе
    if (share > 0.32) {
      out.push({
        level: 'warn',
        title: `Проёмы занимают ${Math.round(share * 100)} % стены ${f.id}`,
        detail: `СП 31-105-2002 п. 4.2.1 допускает до 30 % площади несущей стены. ${area.toFixed(1)} из ${gross.toFixed(1)} м² — нужен расчёт перемычек и связей, табличные сечения не годятся.`,
        fix: 'Уменьшите ширину проёмов, разнесите их по разным стенам или закажите расчёт рамы у конструктора.',
      });
    }
  }

  // СП 31-105-2002 п. 4.3.2: дерево ниже 250 мм от планировочной отметки —
  // только антисептированное. Обвязка и лаги первого этажа попадают под это
  // правило всегда, а в смете отдельной строки на антисептик нет — предупреждаем.
  if (p.floor.enabled || p.foundation.type !== 'none') {
    out.push({
      level: 'info',
      title: 'Антисептик для нижней обвязки',
      detail:
        'СП 31-105-2002 п. 4.3.2: пиломатериалы ниже 250 мм от земли (обвязка, лаги первого этажа, подкладка) обрабатывают антисептиком по СНиП 2.03.11. В смету эта работа не входит.',
      fix: 'Заложите антисептирование обвязки и лаг — примерно 3–5 % от стоимости пиломатериала.',
    });
  }

  // СП 31-105-2002 п. 4.2 (прил. к Минстрою): утеплённому дому нужна
  // приточно-вытяжная вентиляция — через неплотности каркасного дома
  // воздухообмен не обеспечивается, и влага остаётся в стене.
  if (p.insulation.enabled) {
    out.push({
      level: 'info',
      title: 'Приточно-вытяжная вентиляция',
      detail:
        'Для утеплённого каркасного дома нормируется организованный воздухообмен (СП 54.13330, СП 60.13330). Естественная вентиляция через окна зимой даёт теплопотери и конденсат.',
      fix: 'Заложите приточно-вытяжную установку с рекуперацией — она окупается за 3–5 отопительных сезонов.',
    });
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
    // минимальный уклон — свойство покрытия, а не вкуса: ниже него производитель
    // снимает гарантию, и вода заходит под нахлёст
    const minSlope: Record<Project['coating']['type'], number> = {
      metal: 14,
      seam: 7,
      shingle: 11,
      ondulin: 10,
      none: 0,
    };
    const need = minSlope[p.coating.type];
    if (need > 0 && slope < need) {
      out.push({
        level: 'error',
        title: 'Уклон меньше минимального для покрытия',
        detail: `${slope}° при минимуме ${need}° для покрытия «${COATING_LABEL[p.coating.type]}»: под нахлёст задувает и затекает, гарантия не действует.`,
        fix: `Поднимите конёк до ${need}° или смените покрытие на фальц (от 7°) либо на сплошной настил с усиленной гидроизоляцией.`,
      });
    }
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
    if (p.roof.eaveOverhang > span / 2) {
      out.push({
        level: 'error',
        title: 'Свес длиннее половины пролёта',
        detail: `Свес ${p.roof.eaveOverhang} мм при пролёте ${span} мм: стропило становится консолью, и расчёт по нормали ската даёт отрицательный пролёт.`,
        fix: 'Уменьшите свес до 300–800 мм или добавьте выносные кобылки с расчётом консоли.',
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
    const splicedParts = c.cuts.flatMap((g) => g.spliced ?? []);
    const longOnes = splicedParts.reduce((x, o) => x + o.count, 0);
    out.push({
      level: 'info',
      title: 'Длинномеры составные — стыки уже в раскрое',
      detail: `${longOnes} ${plural(longOnes, 'деталь', 'детали', 'деталей')} длиннее ${maxStock} мм (самая длинная — ${Math.round(maxPiece)} мм) ${longOnes === 1 ? 'нарезана' : 'нарезаны'} на сегменты до ${maxStock} мм со стыком над стойкой.`,
      fix: 'Стык усиливайте накладкой 600–1000 мм — в спецификации такие детали помечены «(стык 1/2)».',
    });
  }

  // теплотехника стены: приведённое R и минимально допустимая температура
  // внутренней поверхности (СП 50.13330 п. 5.1, табл. 5 — Δtн не более 4 °С)
  const tSurfMin = p.thermal.tIn - 4;
  // неотапливаемое строение (гараж, навес): тепловая защита не нормируется,
  // но влага всё равно опасна — проверяем её отдельно и без «ошибок»
  const heated = p.insulation.enabled;
  if (!heated) {
    out.push({
      level: 'info',
      title: 'Контур не утеплён — теплотехника не нормируется',
      detail: 'Утеплитель выключен: здание считается неотапливаемым, требования СП 50.13330 к стенам и кровле не применяются.',
      fix: 'Для жилого дома включите утеплитель — расчёт сразу покажет соответствие нормам.',
    });
  }
  if (heated && c.thermal.rWall < c.thermal.req.wall) {
    out.push({
      level: 'error',
      title: 'Стена не дотягивает до норматива по теплу',
      detail: `R = ${c.thermal.rWall.toFixed(2)} против ${c.thermal.req.wall} для ${p.thermal.region} (СП 50.13330, табл. 3). Вырастут счета на отопление и риск конденсата.`,
      fix: 'Увеличьте толщину утеплителя или ширину стойки — R растёт почти линейно по толщине полости.',
    });
  } else if (heated) {
    out.push({
      level: 'ok',
      title: 'Теплотехника стены в норме',
      detail: `R = ${c.thermal.rWall.toFixed(2)} м²·°С/Вт при норме ${c.thermal.req.wall} для ${p.thermal.region}, коэффициент однородности ${c.thermal.homogeneity.toFixed(2)}.`,
    });
  }
  // Средневзвешенное по фасаду — справочная величина: норму сравнивают с R стены
  // (с учётом каркаса) и отдельно с R окна, а не со смешанным числом.
  if (heated && c.thermal.rWindow < c.thermal.req.window) {
    out.push({
      level: 'error',
      title: 'Стеклопакет холоднее нормы',
      detail: `R окна ${c.thermal.rWindow.toFixed(2)} против ${c.thermal.req.window} для ${p.thermal.region} — на откосах будет конденсат.`,
      fix: 'Двухкамерный или трёхкамерный стеклопакет вместо однокамерного.',
    });
  }
  // влага: температура внутренней поверхности и точка росы
  if (heated && c.thermal.dewMargin < 0.5) {
    out.push({
      level: c.thermal.dewMargin < 0 ? 'error' : 'warn',
      title: c.thermal.dewMargin < 0 ? 'На стене выпадает конденсат' : 'Очень малый запас по точке росы',
      detail: `Поверхность стены ${c.thermal.surfaceTemp.toFixed(1)} °С, точка росы ${c.thermal.dewPoint.toFixed(1)} °С при ${p.thermal.tIn} °С и режиме «${p.thermal.humidity === 'dry' ? 'сухой' : p.thermal.humidity === 'wet' ? 'мокрый' : 'нормальный'}». Запас ${c.thermal.dewMargin.toFixed(1)} °С.`,
      fix: 'Добавьте утеплитель: каждый слой снижает температуру точки росы внутри конструкции.',
    });
  } else if (heated && c.thermal.surfaceTemp < tSurfMin) {
    out.push({
      level: 'warn',
      title: 'Стена холоднее санитарного перепада',
      detail: `Температура поверхности ${c.thermal.surfaceTemp.toFixed(1)} °С при ${p.thermal.tIn} °С внутри — перепад ${(p.thermal.tIn - c.thermal.surfaceTemp).toFixed(1)} °С, норма не более 4 °С (СП 50.13330 табл. 5).`,
      fix: 'Увеличьте R стены или поднимите температуру внутреннего воздуха.',
    });
  }
  // паропроницание: считаем поток влаги в плоскость конденсации и накопление за
  // отопительный сезон (СП 50.13330 п. 5.5, 5.7, прил. Д)
  if (heated && c.thermal.condensPlane) {
    out.push({
      level: c.thermal.vaporOk ? 'info' : 'warn',
      title: `Плоскость возможной конденсации — ${c.thermal.condensPlane.toLowerCase()}`,
      detail: `Поток влаги ${c.thermal.vaporFlux.toFixed(2)} мг/(м²·ч), накопление за сезон ${Math.round(c.thermal.condensateYear)} г/м² при сопротивлении паропроницанию до плоскости ${c.thermal.vaporRIn.toFixed(0)} м²·ч·Па/мг.`,
      fix: c.thermal.vaporOk
        ? 'Конструкция просыхает наружу: следите за герметичностью пароизоляции и вентиляцией подкровельного пространства.'
        : 'Увеличьте сопротивление пароизоляции изнутри или уберите плотный слой снаружи — пар должен уходить наружу.',
    });
  } else if (heated && !p.thermal.vaporBarrier) {
    out.push({
      level: 'warn',
      title: 'Нет пароизоляции изнутри',
      detail: 'Влага из воздуха будет проникать в утеплитель: к весне он намокнет, R упадёт в разы.',
      fix: 'Включите пароизоляцию — это 10–15 тыс. ₽ и главная защита каркаса.',
    });
  }

  // теплотехника кровли: утеплённая кровля — половина теплопотерь дома
  if (p.roof.enabled && p.insulation.enabled) {
    if (c.thermal.rRoof < c.thermal.req.roof) {
      out.push({
        level: 'error',
        title: 'Кровля не дотягивает до норматива по теплу',
        detail: `R = ${c.thermal.rRoof.toFixed(2)} против ${c.thermal.req.roof} для ${p.thermal.region} (СП 50.13330, табл. 3): тёплый воздух уходит через скат, на подшивке выпадает конденсат.`,
        // R считаем так же, как в расчёте: толщина утеплителя в полости, а не всё
      // сечение стропила (20 мм уходят на вентзазор), плюс норма для региона
      fix: `Заполните полость стропила: ${p.insulation.roofThickness} мм утеплителя дают R ≈ ${(p.insulation.roofThickness / 1000 / p.thermal.lambda).toFixed(1)} при норме ${c.thermal.req.roof} для ${p.thermal.region}.`,
      });
    } else {
      out.push({
        level: 'ok',
        title: 'Теплотехника кровли в норме',
        detail: `R = ${c.thermal.rRoof.toFixed(2)} м²·°С/Вт при норме ${c.thermal.req.roof} для ${p.thermal.region}.`,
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

  // стойка: сжатие с устойчивостью и предельной гибкостью (СП 64.13330 п. 7.3)
  if (!c.loads.studsOk) {
    out.push({
      level: 'error',
      title: 'Стойки не проходят по устойчивости',
      detail: `Нагрузка на стойку ${c.loads.stud.axial.toFixed(1)} кН против несущей способности ${c.loads.stud.capacity.toFixed(1)} кН (φ = ${c.loads.stud.phi.toFixed(2)}), гибкость ${Math.round(c.loads.stud.slenderness)} при предельной ${c.loads.stud.limitSlenderness} (СП 64.13330 табл. 20).`,
      fix: 'Увеличьте сечение стойки, включите обшивку с двух сторон или уменьшите шаг стоек.',
    });
  } else {
    out.push({
      level: 'ok',
      title: 'Стойки проходят по устойчивости',
      detail: `Загрузка ${Math.round(c.loads.stud.utilization * 100)} %, гибкость ${Math.round(c.loads.stud.slenderness)} при предельной ${c.loads.stud.limitSlenderness}.`,
    });
  }
  // свая: нагрузка против несущей способности (СП 24.13330 п. 7.2, γk = 1,4)
  if (c.loads.pile.applicable && !c.loads.pilesOk) {
    out.push({
      level: 'error',
      title: 'Сваи перегружены',
      detail: `На сваю приходится ${c.loads.pile.load.toFixed(1)} кН, допускается ${c.loads.pile.allow.toFixed(1)} кН (паспортная ${p.foundation.pileCapacity} кН / γk 1,4 по СП 24.13330).`,
      fix: `Уменьшите шаг свай (сейчас ${p.foundation.pileSpacing} мм) или возьмите сваю с большей несущей способностью.`,
    });
  } else if (c.loads.pile.applicable) {
    out.push({
      level: 'ok',
      title: 'Сваи с запасом',
      detail: `На сваю ${c.loads.pile.load.toFixed(1)} кН из ${c.loads.pile.allow.toFixed(1)} кН допускаемых (${Math.round(c.loads.pile.utilization * 100)} %).`,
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
      // сечение ниже утеплителя даст мостик холода — советуем только безопасный шаг
      const minByInsulation = p.insulation.enabled && p.roof.enabled ? p.insulation.roofThickness : 0;
      const lower = Math.max(minByInsulation, Math.min(p.roof.rafterHeight - 40, 200));
      out.push({
        level: 'info',
        title: 'Стропила с большим запасом',
        detail:
          lower < p.roof.rafterHeight
            ? `Загрузка всего ${Math.round(util * 100)}% — сечение можно уменьшить и сэкономить на пиломатериале.`
            : `Загрузка всего ${Math.round(util * 100)}%, но сечение уже минимально допустимое: ниже ${p.roof.rafterHeight} мм не влезет утеплитель кровли ${p.insulation.roofThickness} мм.`,
        fix:
          lower < p.roof.rafterHeight
            ? `Попробуйте ${p.roof.rafterThickness}×${lower} мм: пересчёт мгновенный.`
            : 'Экономию ищите в шаге стропил и толщине обшивки, а не в высоте сечения — она задана утеплителем.',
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
