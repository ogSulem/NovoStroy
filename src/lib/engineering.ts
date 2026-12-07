/**
 * Инженерные проверки по действующим СП (для каркасного дома):
 *
 *  - СП 50.13330.2012/2024 «Тепловая защита зданий»: приведённое сопротивление
 *    теплопередаче с учётом каркаса, сопротивление окон, температура
 *    внутренней поверхности и точка росы, сопротивление паропроницанию;
 *  - СП 20.13330.2016 «Нагрузки и воздействия»: снег, ветер, полезные нагрузки;
 *  - СП 64.13330.2017 «Деревянные конструкции»: стойки, стропила, лаги —
 *    напряжение, устойчивость, прогиб;
 *  - СП 24.13330.2021 «Свайные фундаменты»: сравнение нагрузки на сваю
 *    с несущей способностью.
 *
 * Всё считается в «строительных» единицах: мм, кг, кН, МПа, м²·°С/Вт.
 */

// ---------------------------------------------------------------- материалы
/** λ, Вт/(м·°С), условия эксплуатации Б (СП 50.13330 прил. Т). */
export const LAMBDA = {
  osb: 0.13,
  plywood: 0.12,
  gypsum: 0.21,
  insulation: 0.038, // переопределяется проектом
  pine: 0.15,
  membrane: 0.0, // плёнка в тепловом расчёте не учитывается
  air: 0.0,
} as const;

/** Паропроницаемость μ, мг/(м·ч·Па) — справочно (СП 50.13330 прил. Т). */
export const VAPOR_MU = {
  gypsum: 0.09,
  osb: 0.12,
  plywood: 0.02,
  insulation: 0.6,
  pine: 0.06,
  membrane: 0.5,
  air: 1,
} as const;

/** Коэффициенты теплоотдачи, Вт/(м²·°С): СП 50.13330 табл. 4 и 6. */
export const ALPHA_INT = 8.7; // стены, полы, гладкие потолки
export const ALPHA_EXT = 23; // наружные стены и покрытия (без вентфасада)
export const ALPHA_EXT_VENT = 12; // стены с вентилируемым фасадом
export const ALPHA_EXT_FLOOR = 12; // перекрытие над вентилируемым подпольем

/** Требуемое сопротивление по ГСОП (СП 50.13330 табл. 3, жилые здания). */
export function requiredR(gsop: number) {
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return {
    wall: r2(0.00035 * gsop + 1.4),
    roof: r2(0.0005 * gsop + 2.2),
    floor: r2(0.00045 * gsop + 1.9),
    window: r2(0.000075 * gsop + 0.15),
  };
}

/** Тип заполнения проёма. */
export type Frames = 'single' | 'double' | 'triple' | 'energy';

/**
 * Сопротивление теплопередаче окна в сборе (СП 50.13330 прил. К):
 * однокамерный, двухкамерный, трёхкамерный с i-стеклом, энергосберегающий
 * двухкамерный с аргоном и напылением.
 */
export function windowR(frames: Frames): number {
  if (frames === 'single') return 0.36;
  if (frames === 'triple') return 0.72;
  if (frames === 'energy') return 1.0;
  return 0.54;
}

export interface LayerSpec {
  name: string;
  /** толщина, мм (0 — плёнка/мембрана) */
  thickness: number;
  /** λ, Вт/(м·°С) */
  lambda: number;
  /** μ, мг/(м·ч·Па) */
  mu: number;
  /** несущий каркас: в этом слое чередуются дерево и утеплитель */
  frame?: { share: number; lambdaWood: number; lambdaFill: number; fillR?: number };
  /** сопротивление паропроницанию, м²·ч·Па/мг, если задаётся напрямую (плёнки) */
  rp?: number;
}

export interface ThermalResult {
  /** сопротивление однородной конструкции (слои без каркаса) */
  rUniform: number;
  /** приведённое: каркас учтён параллельным путём тепла */
  r: number;
  /** коэффициент теплотехнической однородности r = R_пр / R_усл */
  homogeneity: number;
  /** сопротивление окна, м²·°С/Вт */
  rWindow: number;
  /** средневзвешенное по площади фасада (с окнами) */
  rWallAvg: number;
  /** доля проёмов в фасаде, 0…1 */
  glazingShare: number;
  /** температура внутренней поверхности стены, °С */
  surfaceTemp: number;
  /** температура точки росы при выбранной влажности, °С */
  dewPoint: number;
  /** запас до конденсата, °С (положительный — конденсата нет) */
  dewMargin: number;
  /** плоскость возможной конденсации: имя слоя или null */
  condensPlane: string | null;
  /** фактическое сопротивление паропроницанию до плоскости конденсации */
  vaporRIn: number;
  /** поток влаги в плоскость конденсации, мг/(м²·ч) */
  vaporFlux: number;
  /** сколько конденсата накопится за отопительный сезон, г/м² */
  condensateYear: number;
  /** конструкция просыхает наружу: конденсат не накапливается */
  vaporOk: boolean;
  layers: { name: string; r: number; mu: number }[];
  u: number;
}

/** Давление насыщенного пара, Па (формула Магнуса). */
export function satPressure(t: number): number {
  return 610.94 * Math.exp((17.625 * t) / (t + 243.04));
}

/** Точка росы, °С, при температуре t и относительной влажности rh (0…1). */
export function dewPoint(t: number, rh: number): number {
  const a = 17.27;
  const b = 237.7;
  const g = (a * t) / (b + t) + Math.log(Math.max(0.01, Math.min(1, rh)));
  return (b * g) / (a - g);
}

/**
 * Теплотехника ограждения: слои, каркас, окна, точка росы, паропроницание.
 * surface: коэффициенты теплоотдачи снаружи и изнутри.
 */
export function thermalEnvelope(opts: {
  layers: LayerSpec[];
  alphaExt: number;
  tIn: number;
  tOut: number;
  rhIn: number;
  frames?: Frames;
  /** площадь глухой части фасада и проёмов, м² — для средневзвешенного R */
  wallArea?: number;
  windowArea?: number;
}): ThermalResult {
  const { layers, alphaExt, tIn, tOut, rhIn } = opts;
  const rsi = 1 / ALPHA_INT;
  const rse = 1 / alphaExt;

  const uniformCore = layers.reduce((s, l) => s + (l.thickness > 0 ? l.thickness / 1000 / l.lambda : 0), 0);
  const rUniform = rsi + uniformCore + rse;

  // приведённое сопротивление: каркас — параллельный путь тепла
  let rEff = rUniform;
  const frameLayer = layers.find((l) => l.frame);
  if (frameLayer?.frame && frameLayer.thickness > 0) {
    const { share, lambdaWood, lambdaFill, fillR } = frameLayer.frame;
    const rest = uniformCore - frameLayer.thickness / 1000 / frameLayer.lambda;
    const rFill = rsi + rest + (fillR ?? frameLayer.thickness / 1000 / lambdaFill) + rse;
    const rWood = rsi + rest + frameLayer.thickness / 1000 / lambdaWood + rse;
    const uEff = share / rWood + (1 - share) / rFill;
    rEff = 1 / uEff;
  }

  const rWindow = windowR(opts.frames ?? 'double');
  const wallArea = Math.max(0, opts.wallArea ?? 0);
  const windowArea = Math.max(0, opts.windowArea ?? 0);
  const totalArea = wallArea + windowArea;
  const glazingShare = totalArea > 0 ? windowArea / totalArea : 0;
  const rWallAvg =
    totalArea > 0 ? totalArea / (wallArea / rEff + windowArea / rWindow) : rEff;

  const surfaceTemp = tIn - ((tIn - tOut) / Math.max(0.1, rEff)) * rsi;
  const dp = dewPoint(tIn, rhIn);

  // Паропроницание (СП 50.13330 п. 5.5, 5.7, прил. Д): идём по толще, считаем
  // температуру и парциальное давление пара на каждой границе. Конденсат
  // возможен там, где давление пара превышает давление насыщения.
  const rhOut = 0.8;
  const eIn = rhIn * satPressure(tIn);
  const eOut = rhOut * satPressure(tOut);
  const rpOf = (l: LayerSpec) => l.rp ?? (l.thickness > 0 ? l.thickness / 1000 / Math.max(0.01, l.mu) : 0);
  const rpTotal = layers.reduce((s, l) => s + rpOf(l), 0) || 1;
  let rpAcc = 0;
  let rAcc = rsi;
  let condensPlane: string | null = null;
  let vaporRIn = 0;
  let vaporFlux = 0;
  // Граница слоёв: температура и парциальное давление пара. Если давление пара
  // превышает давление насыщения — в этой плоскости возможен конденсат
  // (СП 50.13330 п. 5.5, прил. Д). Считаем поток влаги в плоскость и проверяем,
  // успевает ли конструкция просыхать наружу.
  for (const l of layers) {
    rAcc += l.thickness > 0 ? l.thickness / 1000 / l.lambda : 0;
    rpAcc += rpOf(l);
    // температура по слоям считается по сопротивлению самих слоёв (путь
    // утеплителя); каркас учитывается только в приведённом R
    const t = tIn - ((tIn - tOut) / Math.max(0.1, rUniform)) * rAcc;
    const E = satPressure(t);
    const e = eIn - ((eIn - eOut) * rpAcc) / rpTotal;
    if (e > E && condensPlane === null) {
      condensPlane = l.name;
      vaporRIn = rpAcc;
      const rpOut = Math.max(0.01, rpTotal - rpAcc);
      // мг/(м²·ч): приход изнутри минус уход наружу
      vaporFlux = (eIn - E) / Math.max(0.01, rpAcc) - (E - eOut) / rpOut;
      break;
    }
  }
  // отопительный сезон ≈ 210 сут = 5040 ч
  const condensateYear = Math.max(0, vaporFlux) * 5040 / 1000; // г/м²
  // до 60 г/м² за сезон конструкция высыхает летом и не накапливает влагу
  const vaporOk = condensPlane === null || condensateYear <= 60;

  return {
    rUniform,
    r: rEff,
    homogeneity: rEff / rUniform,
    rWindow,
    rWallAvg,
    glazingShare,
    surfaceTemp,
    dewPoint: dp,
    dewMargin: surfaceTemp - dp,
    condensPlane,
    vaporRIn,
    vaporFlux,
    condensateYear,
    vaporOk,
    layers: layers.map((l) => ({
      name: l.name,
      r: l.thickness > 0 ? l.thickness / 1000 / l.lambda : 0,
      mu: l.mu,
    })),
    u: 1 / rWallAvg,
  };
}

// ------------------------------------------------------------------ прочность
/** Расчётное сопротивление сосны 2 сорта изгибу/сжатию, МПа (СП 64.13330). */
export const R_BEND = 13;
export const R_COMP = 13;
/** Модуль упругости вдоль волокон, МПа. */
export const E_WOOD = 10000;

export interface SectionCheck {
  stress: number;
  allow: number;
  /** прогиб, мм */
  deflection: number;
  limit: number;
  /** 0…1 — насколько использован запас; >1 — не проходит */
  utilization: number;
  ok: boolean;
}

/** Изгиб однопролётной шарнирной балки равномерной нагрузкой (кН/м). */
export function bending(b: number, h: number, spanM: number, loadKNm: number, limitRatio = 200): SectionCheck {
  const bm = b / 1000;
  const hm = h / 1000;
  const W = (bm * hm * hm) / 6;
  const I = (bm * Math.pow(hm, 3)) / 12;
  const M = (loadKNm * spanM * spanM) / 8; // кН·м
  const stress = (M / W) / 1000; // МПа
  const deflection = ((5 * loadKNm * Math.pow(spanM, 4)) / (384 * E_WOOD * 1000 * I)) * 1000; // мм
  const limit = (spanM * 1000) / limitRatio;
  const util = Math.max(stress / R_BEND, deflection / Math.max(0.1, limit));
  return { stress, allow: R_BEND, deflection, limit, utilization: util, ok: util <= 1 };
}

/** Коэффициент устойчивости сжатого элемента по гибкости (СП 64.13330). */
export function buckling(lam: number): number {
  if (lam <= 0) return 1;
  if (lam <= 70) return Math.max(0.3, 1 - 0.8 * Math.pow(lam / 100, 2));
  return Math.min(1, 3130 / (lam * lam));
}

/**
 * Стойка каркаса: центральное сжатие с учётом устойчивости (СП 64.13330 п. 7.3).
 * Если обшивка закреплена с двух сторон, она раскрепляет тонкое направление, и
 * стойка теряет устойчивость изгибом в плоскости стены (i = h/√12); без обшивки
 * расчёт идёт по слабой оси (i = b/√12) — так же, как в СП 31-105 табл. 7.2.3
 * ограничивает свободную высоту стоек только при отсутствии обшивок.
 */
export function studCheck(opts: {
  thickness: number;
  width: number;
  height: number;
  /** нагрузка на стойку, кН */
  axial: number;
  /** обшивка раскрепляет стойку в слабой плоскости */
  braced?: boolean;
}): SectionCheck & {
  axial: number;
  slenderness: number;
  /** предельная гибкость сжатого элемента, СП 64.13330 табл. 20 */
  limitSlenderness: number;
  phi: number;
  capacity: number;
} {
  const { thickness, width, height, axial } = opts;
  const braced = opts.braced ?? true;
  const i = (braced ? width : Math.min(thickness, width)) / Math.sqrt(12); // мм
  const lam = height / i;
  const phi = buckling(lam);
  const area = (thickness * width) / 1e6; // м²
  const capacity = phi * R_COMP * 1000 * area; // кН
  const util = axial / Math.max(0.001, capacity);
  // предельная гибкость сжатых второстепенных элементов — 150 (СП 64.13330 табл. 20)
  const limitSlenderness = 150;
  return {
    stress: (axial * 1000) / area / 1e6,
    allow: R_COMP * phi,
    deflection: 0,
    limit: 0,
    utilization: util,
    ok: util <= 1 && lam <= limitSlenderness,
    axial,
    slenderness: lam,
    limitSlenderness,
    phi,
    capacity,
  };
}

/**
 * Проверка сваи: нагрузка на сваю против несущей способности (СП 24.13330 п. 7.2).
 * Fd берётся табличной из паспорта сваи, делится на γk = 1,4 (без статических
 * испытаний). Для ленты и УШП проверка не применяется — там считают основание.
 */
export function pileCheck(opts: {
  weightKG: number;
  piles: number;
  capacityKN: number;
  perimeterM: number;
  applicable?: boolean;
}) {
  const applicable = (opts.applicable ?? true) && opts.piles > 0;
  const N = ((opts.weightKG / 1000) * 9.81) / Math.max(1, opts.piles); // кН/сваю
  const allow = Math.max(1, opts.capacityKN) / 1.4; // γk = 1,4 по СП 24.13330
  const spacingLoad = opts.perimeterM > 0 ? opts.weightKG / 1000 / opts.perimeterM : 0;
  return {
    load: N,
    allow,
    utilization: N / allow,
    ok: !applicable || N <= allow,
    lineLoad: spacingLoad,
    applicable,
  };
}

/** Снеговая нагрузка: μ по уклону и снеговому району (СП 20.13330 п. 10). */
export function snowLoad(regionKGm2: number, slopeDeg: number) {
  const mu = slopeDeg <= 30 ? 1 : slopeDeg <= 60 ? (60 - slopeDeg) / 30 : 0;
  return { mu, value: regionKGm2 * mu };
}
