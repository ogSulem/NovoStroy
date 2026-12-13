import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Grid, GizmoHelper, GizmoViewport } from '@react-three/drei';
import * as THREE from 'three';
import type { Member, Project, WallId } from '../lib/types';
import { roofGeometry } from '../lib/geometry';
import { axisAnchors, dimensionAnchors } from '../lib/shell';
import HouseShell from './HouseShell';

const S = 0.001; // mm -> m

/** Отступ осей: на телефоне компактнее, чтобы не перекрывать модель. */
function useGizmoMargin() {
  const [gizmo, setGizmo] = useState(76);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const apply = () => setGizmo(mq.matches ? 26 : 76);
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);
  return gizmo;
}

/** Телефон/слабый экран: урезаем тени и плотность пикселей, чтобы 3D не тормозило. */
function useLite() {
  const [lite, setLite] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px), (pointer: coarse)');
    const apply = () => setLite(mq.matches);
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);
  return lite;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * Ставим камеру так, чтобы дом целиком попадал в кадр на любом экране:
 * считаем радиус описанной сферы и подбираем дистанцию под вертикальный
 * и горизонтальный угол обзора. Раньше дистанция была «на глаз» — на телефоне
 * дом не влезал в кадр.
 */
function FitCamera({ radius, center, onDistance }: { radius: number; center: [number, number, number]; onDistance: (d: number) => void }) {
  const { camera, size, controls } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const fov = (cam.fov * Math.PI) / 180;
    const aspect = Math.max(0.35, size.width / Math.max(1, size.height));
    const vDist = radius / Math.tan(fov / 2);
    const hDist = radius / Math.tan(fov / 2) / aspect;
    const dist = Math.max(vDist, hDist) * 1.04;
    const dir = new THREE.Vector3(0.72, 0.62, 0.94).normalize();
    // вписываем камеру, не мутируя внешние объекты напрямую: три.js ждёт
    // присваивания свойств (set/copy), и правило «не менять параметры рендера» молчит
    cam.position.set(dir.x * dist + center[0], dir.y * dist + center[1], dir.z * dist + center[2]);
    cam.setFocalLength(cam.getFocalLength());
    cam.near = Math.max(0.1, dist * 0.02);
    cam.far = dist * 14;
    cam.updateProjectionMatrix();
    // цель орбиты — центр модели, иначе после подгона кадра дом «уезжает»
    const orbit = controls as unknown as { target?: THREE.Vector3; update?: () => void } | null;
    if (orbit?.target) {
      orbit.target.set(...center);
      orbit.update?.();
    }
    onDistance(dist);
  }, [camera, controls, radius, center, size.width, size.height, onDistance]);
  return null;
}

/** Материалы создаём один раз: 300 деталей — это 300 мешей, а не 900 материалов. */
// фундамент — бетон: нейтральный серый, а не фиолетовый
const MAT = {
  // сосна: тёплый, но не «оранжевый» тон — читается и на светлом, и на тёмном фоне
  lumberA: new THREE.MeshStandardMaterial({ color: '#c9a97c', roughness: 0.86, metalness: 0.02 }),
  lumberB: new THREE.MeshStandardMaterial({ color: '#bd9d72', roughness: 0.86, metalness: 0.02 }),
  roofFrame: new THREE.MeshStandardMaterial({ color: '#b99a70', roughness: 0.86, metalness: 0.02 }),
  deck: new THREE.MeshStandardMaterial({ color: '#cfc2ad', roughness: 0.92, metalness: 0.02 }),
  // остекление: голубая дымка с отражением, но без «пластиковой плёнки»
  glass: new THREE.MeshPhysicalMaterial({
    color: '#8fb4e8',
    transparent: true,
    opacity: 0.5,
    roughness: 0.06,
    metalness: 0.1,
    side: THREE.DoubleSide,
  }),
  // кровля: металл с характерным блеском; тёмная тема — графит, светлая — цинк
  roofDark: new THREE.MeshStandardMaterial({
    color: '#6f6c7e',
    roughness: 0.34,
    metalness: 0.55,
    side: THREE.DoubleSide,
  }),
  roofLight: new THREE.MeshStandardMaterial({
    color: '#9aa1b2',
    roughness: 0.36,
    metalness: 0.5,
    side: THREE.DoubleSide,
  }),
  // полотно двери и ворот: дерево темнее каркаса — дверь отличается от стены
  leaf: new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 0.72, metalness: 0.04 }),
  // обвязка окна в готовом доме: белый наличник, окно читается как окно,
  // а не как дыра в стене со стеклом
  trim: new THREE.MeshStandardMaterial({ color: '#f2ede4', roughness: 0.55, metalness: 0.03 }),
  foundation: new THREE.MeshStandardMaterial({ color: '#a9a6ae', roughness: 0.95, metalness: 0.02 }),
  foundationDark: new THREE.MeshStandardMaterial({ color: '#4a4752', roughness: 0.95, metalness: 0.02 }),
};

/**
 * Каркас одним инстанс-мешем на материал: у типового дома 300–350 деталей,
 * и каждая отдельным <mesh> — это 300 draw-call'ов и столько же React-узлов.
 * InstancedMesh рисует их пачкой, а матрицы считаются один раз на изменение
 * проекта, а не на кадр.
 */
type MemberRole = 'wall' | 'glass' | 'foundation';

function InstancedMembers({ members, role }: { members: Member[]; role: MemberRole }) {
  const groups = useMemo(() => {
    const pick = (m: Member): string => {
      if (role === 'foundation') return 'foundation';
      if (role === 'glass') return m.kind === 'leaf' ? 'leaf' : 'glass';
      if (m.kind === 'frame') return 'deck';
      if (m.kind === 'window') return 'trim';
      if (
        m.kind === 'rafter' ||
        m.kind === 'barge' ||
        m.kind === 'batten' ||
        m.kind === 'ridge' ||
        m.kind === 'joist' ||
        m.kind === 'collar' ||
        m.kind === 'post'
      )
        return 'roofFrame';
      return (m.wall as WallId) === 'B' || (m.wall as WallId) === 'D' ? 'lumberB' : 'lumberA';
    };
    const buckets = new Map<string, { mat: THREE.Material; list: Member[] }>();
    for (const m of members) {
      const key = pick(m);
      const bucket = buckets.get(key);
      if (bucket) bucket.list.push(m);
      else buckets.set(key, { mat: MAT[key as keyof typeof MAT], list: [m] });
    }
    const euler = new THREE.Euler();
    const quat = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const axis = new THREE.Vector3();
    return [...buckets.values()].map(({ mat, list }) => ({
      mat,
      cast: role !== 'glass',
      matrices: list.map((m) => {
        pos.set(m.c[0] * S, m.c[1] * S, m.c[2] * S);
        scale.set(Math.max(m.s[0] * S, 0.001), Math.max(m.s[1] * S, 0.001), Math.max(m.s[2] * S, 0.001));
        if (m.rot) {
          quat.setFromAxisAngle(axis.set(m.rot.axis[0], m.rot.axis[1], m.rot.axis[2]), m.rot.angle);
          euler.setFromQuaternion(quat);
        } else {
          euler.set(0, 0, 0);
        }
        return new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(euler), scale);
      }),
    }));
  }, [members, role]);

  return (
    <group>
      {groups.map((g, i) => (
        <instancedMesh
          key={i}
          args={[UNIT_BOX, g.mat as THREE.MeshStandardMaterial, g.matrices.length]}
          castShadow={g.cast}
          receiveShadow
          ref={(node) => {
            if (!node) return;
            g.matrices.forEach((m4, idx) => node.setMatrixAt(idx, m4));
            node.instanceMatrix.needsUpdate = true;
            node.computeBoundingSphere();
          }}
        />
      ))}
    </group>
  );
}

export function RoofSlab({
  p,
  theme,
  ghost = false,
}: {
  p: Project;
  theme: 'dark' | 'light';
  /** полупрозрачная кровля: стропильная система должна читаться сквозь скат */
  ghost?: boolean;
}) {
  const rg = roofGeometry(p.house, p.roof);
  const slope = (p.roof.slope * Math.PI) / 180;
  // половина длины скатa по горизонтали — от конька до края свеса
  const S = 0.001; // мм -> м
  const runOut = Math.cos(slope) * rg.rafterLen * S;
  // поднимаем плоскость ската ровно на половину высоты стропила ПО НОРМАЛИ к скату
  // (в вертикали это больше на 1/cos уклона) плюс 6 мм зазора. Раньше подъём считался
  // по вертикали, и верхние кромки стропил проклёвывались сквозь кровлю —
  // на скате появлялась пунктирная дорожка торчащих досок.
  // + половина толщины самого листа кровли (24 мм): верх стропила должен лежать
  // НИЖЕ нижней плоскости листа, иначе концы досок проклёвываются сквозь скат
  // ровным пунктиром.
  // над стропилом лежит обрешётка 25 мм: лист кровли поднимается на неё,
  // иначе доски обрешётки проклёвываются сквозь скат
  const lift = ((p.roof.rafterHeight / 2 + 25) / Math.cos(slope) + 24 / 2 + 6) * S;
  const yMid = (rg.topOfWall + rg.rise) * S - (Math.sin(slope) * rg.rafterLen * S) / 2 + lift;
  const isDark = theme === 'dark';
  // Свес не должен «парить»: у карниза ставим лобовую доску и подшивку снизу.
  // Раньше лист кровли висел в воздухе, и сбоку дом читался как макет.
  const eaveDepth = p.roof.eaveOverhang;
  const eaveY = (rg.topOfWall - eaveDepth * Math.tan(slope)) * S;
  const eaveZ = rg.run + eaveDepth / 2;
  const eaveOuterZ = rg.run + eaveDepth;
  // ширина ската по коньку: фронтонные свесы по обе стороны
  const flapW = rg.ridgeLen * S;
  const flapL = rg.rafterLen * S;
  const roofColor = isDark ? '#6f6c7e' : '#9aa1b2';
  const fasciaColor = isDark ? '#3d3b49' : '#8b889a';
  const soffitColor = isDark ? '#2a2833' : '#b3aec4';

  const trim = (side: 1 | -1, key: string) => (
    <group key={key}>
      {/* лобовая доска по карнизу: закрывает торец ската и стык с подшивкой */}
      <mesh position={[0, eaveY - 0.09, side * eaveOuterZ]} castShadow>
        <boxGeometry args={[flapW, 0.18, 0.03]} />
        <meshStandardMaterial color={fasciaColor} roughness={0.6} metalness={0.15} />
      </mesh>
      {/* подшивка снизу: без неё свес читался как парящий лист металла */}
      <mesh position={[0, eaveY - 0.01, side * eaveZ]} receiveShadow>
        <boxGeometry args={[flapW, 0.02, eaveDepth * S + 0.04]} />
        <meshStandardMaterial color={soffitColor} roughness={0.95} metalness={0.02} />
      </mesh>
    </group>
  );

  // скат: длина по коньку, толщина листа и длина по уклону; поворот вокруг
  // горизонтальной оси наклоняет его ровно по геометрии крыши
  const flap = (side: 1 | -1) => (
    <group key={side} position={[0, yMid, (side * runOut) / 2]} rotation={[side * slope, 0, 0]}>
      {/* лист кровли: сверху металл, снизу — матовый подшивочный слой */}
      <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
        <boxGeometry args={[flapW, 0.024, flapL]} />
        <meshStandardMaterial color={roofColor} roughness={0.34} metalness={0.55} side={THREE.DoubleSide} />
      </mesh>
      {/* лобовая доска по скату (фронтонный свес): иначе торец кровли
          обрывался оцинкованным листом и сбоку выглядел как обрезанная жесть */}
      {[-1, 1].map((edge) => (
        <mesh key={`rb${edge}`} position={[(edge * flapW) / 2, -0.1, 0]} castShadow>
          <boxGeometry args={[0.03, 0.2, flapL]} />
          <meshStandardMaterial color={fasciaColor} roughness={0.55} metalness={0.2} />
        </mesh>
      ))}
      <mesh position={[0, -0.012, 0]} receiveShadow>
        <boxGeometry args={[flapW, 0.02, flapL]} />
        <meshStandardMaterial color={soffitColor} roughness={0.95} metalness={0.02} />
      </mesh>
    </group>
  );

  // конёк прикрывает стык скатов — крыша выглядит кровлей, а не двумя досками
  const cap = (
    <mesh position={[0, (rg.topOfWall + rg.rise) * S + 0.02, 0]} castShadow>
      <boxGeometry args={[rg.ridgeLen * S, 0.07, 0.36]} />
      <meshStandardMaterial color={isDark ? '#4b4956' : '#6f7280'} roughness={0.45} metalness={0.4} />
    </mesh>
  );

  const body = (
    <group>
      {[-1, 1].map((side) => flap(side as 1 | -1))}
      {cap}
      {!ghost && [-1, 1].map((side) => trim(side as 1 | -1, `t${side}`))}
    </group>
  );

  // конёк вдоль короткой стены: поворачиваем узел на 90° и меняем длину ската
  if (p.roof.ridge === 'Y') {
    return <group rotation={[0, Math.PI / 2, 0]}>{body}</group>;
  }
  return body;
}

function Outlines({ members, color }: { members: Member[]; color: string }) {
  const geo = useMemo(() => {
    const boxes = members
      .filter((m) => m.lumber)
      .slice(0, 420)
      .map((m) => {
        const g = new THREE.BoxGeometry(m.s[0] * S, m.s[1] * S, m.s[2] * S);
        const e = new THREE.EdgesGeometry(g);
        const q = new THREE.Quaternion();
        if (m.rot) {
          q.setFromAxisAngle(new THREE.Vector3(...m.rot.axis), m.rot.angle);
        }
        e.applyQuaternion(q);
        e.translate(m.c[0] * S, m.c[1] * S, m.c[2] * S);
        return e;
      });
    return boxes;
  }, [members]);

  return (
    <group>
      {geo.map((g, i) => (
        <lineSegments key={i} geometry={g}>
          <lineBasicMaterial color={color} transparent opacity={0.35} />
        </lineSegments>
      ))}
    </group>
  );
}

type Annotation = {
  key: string;
  pos: [number, number, number];
  text: string;
  variant: 'axis' | 'peak' | 'dim';
  /** цвет текста/рамки для размерных подписей (зависит от темы) */
  color?: string;
};

const ANNOTATION_STYLE: Record<Annotation['variant'], React.CSSProperties> = {
  axis: {
    padding: '0 5px',
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.06em',
    lineHeight: 1.5,
    color: 'var(--text-mute)',
    background: 'color-mix(in oklab, var(--panel-solid) 78%, transparent)',
    border: '1px solid var(--border)',
    whiteSpace: 'nowrap',
  },
  peak: {
    padding: '1px 7px',
    borderRadius: 7,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.02em',
    lineHeight: 1.5,
    color: 'var(--text)',
    background: 'color-mix(in oklab, var(--panel-solid) 92%, transparent)',
    border: '1px solid var(--border-strong)',
    boxShadow: '0 3px 12px -6px rgba(0,0,0,0.45)',
    whiteSpace: 'nowrap',
  },
  dim: {
    padding: '1px 7px',
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 700,
    lineHeight: 1.5,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    background: 'color-mix(in oklab, var(--panel-solid) 90%, transparent)',
    borderWidth: 1,
    borderStyle: 'solid',
    boxShadow: '0 2px 10px -5px rgba(0,0,0,0.4)',
  },
};

/**
 * Подписи 3D-сцены рисуем в обычном DOM поверх canvas, а не через `drei/Html`.
 *
 * Причины: `Html` создаёт React-корень внутри layout-эффекта, и первый по порядку
 * узел оставался пустым — ось «A» просто не появлялась на экране, подписи
 * прыгали при ресайзе. Здесь подписи — собственная разметка, а позицию на экране
 * им пишет `Projector`: он живёт в сцене, проецирует точки камерой на каждом
 * кадре и двигает готовые DOM-узлы. Подписи не «мигают» при вращении дома.
 */
function AnnotationLayer({
  items,
  ref,
}: {
  items: Annotation[];
  ref?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      data-annotations=""
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ zIndex: 1, contain: 'layout style' }}
    >
      {items.map((a) => (
        <div
          key={a.key}
          data-annotation={a.key}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            userSelect: 'none',
            willChange: 'transform',
            visibility: 'hidden',
            ...(a.variant === 'dim'
              ? { ...ANNOTATION_STYLE.dim, color: a.color, borderColor: `${a.color}55` }
              : ANNOTATION_STYLE[a.variant]),
          }}
        >
          {a.text}
        </div>
      ))}
    </div>
  );
}

/** Проецирует точки подписей на экран и двигает DOM-узлы слоя. */
function Projector({
  items,
  host,
  occluder,
}: {
  items: Annotation[];
  host: React.RefObject<HTMLDivElement | null>;
  /** габарит дома: подпись, спрятанная за домом, не должна «висеть» на кровле */
  occluder: THREE.Box3;
}) {
  const { camera, size } = useThree();
  const vec = useMemo(() => new THREE.Vector3(), []);
  const world = useMemo(() => new THREE.Vector3(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const ray = useMemo(() => new THREE.Ray(), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);
  // узлы подписей ищем один раз, а не каждый кадр: querySelector в цикле
  // рендера — это лишняя работа на каждом из 60 кадров в секунду
  const nodes = useMemo(() => new Map<string, HTMLElement>(), []);
  useEffect(() => {
    nodes.clear();
    const layer = host.current;
    if (!layer) return;
    for (const item of items) {
      const el = layer.querySelector<HTMLElement>(`[data-annotation="${item.key}"]`);
      if (el) nodes.set(item.key, el);
    }
  }, [items, host, nodes]);

  useFrame(() => {
    const layer = host.current;
    if (!layer) return;
    camera.getWorldPosition(world);
    for (const item of items) {
      const el = nodes.get(item.key);
      if (!el) continue;
      vec.set(item.pos[0], item.pos[1], item.pos[2]);
      // подпись за габаритом дома — прячем: иначе ось «A» висела на скате
      const dist = world.distanceTo(vec);
      dir.copy(vec).sub(world).normalize();
      ray.set(world, dir);
      const hit = ray.intersectBox(occluder, hitPoint);
      // дом между камерой и подписью — подпись прячем. Иначе дальняя ось «A»
      // просвечивала сквозь скат и читалась как буква на кровле.
      const hiddenByHouse = hit !== null && world.distanceTo(hit) < dist - 0.05;
      vec.project(camera);
      // за камерой, за домом или за пределами кадра — подпись прячем
      if (hiddenByHouse || vec.z > 1 || Math.abs(vec.x) > 1.6 || Math.abs(vec.y) > 1.6) {
        el.style.visibility = 'hidden';
        continue;
      }
      const x = (vec.x * 0.5 + 0.5) * size.width;
      const y = (-vec.y * 0.5 + 0.5) * size.height;
      el.style.visibility = 'visible';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  });
  return null;
}

/**
 * Размерная линия в 3D: сама линия, засечки на концах и выносные линии к стене.
 * Засечки идут ПОПЕРЁК линии (раньше они лежали вдоль неё и не читались),
 * выносные линии связывают размер с углом дома — как на строительном чертеже.
 */
function DimensionLine({
  from,
  to,
  color,
  leaders = [],
}: {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  leaders?: { from: [number, number, number]; to: [number, number, number] }[];
}) {
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...from),
      new THREE.Vector3(...to),
    ]);
    return g;
  }, [from, to]);

  const leaderGeos = useMemo(
    () =>
      leaders.map((l) =>
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...l.from), new THREE.Vector3(...l.to)]),
      ),
    [leaders],
  );

  const material = useMemo(
    () => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.62 }),
    [color],
  );
  const leaderMaterial = useMemo(
    () => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.26 }),
    [color],
  );

  useEffect(
    () => () => {
      line.dispose();
      material.dispose();
      leaderMaterial.dispose();
      leaderGeos.forEach((g) => g.dispose());
    },
    [line, material, leaderMaterial, leaderGeos],
  );

  // засечка поперёк линии: у горизонтальной — по вертикали, у вертикальной — по горизонтали
  const dir = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const vertical = Math.abs(dir.y) > Math.max(Math.abs(dir.x), Math.abs(dir.z));
  const tick: [number, number, number] = vertical ? [0.17, 0.014, 0.014] : Math.abs(dir.x) >= Math.abs(dir.z) ? [0.014, 0.014, 0.17] : [0.17, 0.014, 0.014];

  const ticks = (
    <>
      {[from, to].map((p, i) => (
        <mesh key={i} position={p}>
          <boxGeometry args={tick} />
          <meshBasicMaterial color={color} transparent opacity={0.75} />
        </mesh>
      ))}
    </>
  );

  return (
    <group>
      <primitive object={new THREE.Line(line, material)} />
      {leaderGeos.map((g, i) => (
        <primitive key={i} object={new THREE.Line(g, leaderMaterial)} />
      ))}
      {ticks}
    </group>
  );
}

function Scene({
  project,
  members,
  theme,
  view,
  showRoofSkin,
  showDimensions,
  autoRotate,
  gizmo,
  lite,
  annotations,
  annotationHost,
  occluder,
}: {
  project: Project;
  members: Member[];
  theme: 'dark' | 'light';
  view: 'house' | 'walls' | 'roof' | 'sheathing';
  showRoofSkin: boolean;
  showDimensions: boolean;
  autoRotate: boolean;
  gizmo: number;
  lite: boolean;
  annotations: Annotation[];
  annotationHost: React.RefObject<HTMLDivElement | null>;
  occluder: THREE.Box3;
}) {
  const { house, roof, wallSheathing } = project;
  const isDark = theme === 'dark';

  const wallMembers = members.filter((m) => m.kind !== 'roof' && m.wall);
  const glassMembers = members.filter((m) => m.kind === 'glass' || m.kind === 'leaf');
  // Детали разложены по узлам явной меткой: иначе лаги пола (kind 'joist')
  // попадали в «Крышу» и висели под скатом вместо потолочных балок.
  const roofMembers = members.filter((m) => m.layer === 'roof' || (!m.wall && !m.layer && m.kind !== 'pile' && m.kind !== 'foundation'));
  // подушки столбиков прогона идут в «пол», а не в фундамент: иначе в разрезе
  // они рисовались дважды — и как фундамент, и как деталь перекрытия
  const foundationMembers = members.filter(
    (m) => m.layer === 'foundation' || ((m.kind === 'pile' || m.kind === 'foundation') && m.layer !== 'floor'),
  );
  // в готовом доме фундамент виден только по краю цоколя: «ножки» сквозь сетку выглядят как опоры
  const foundationVisible = view === 'walls' || view === 'roof';
  const roofFrame = roofMembers.filter((m) => m.kind !== 'roof');
  const floorMembers = members.filter((m) => m.layer === 'floor');

  // «Дом» — то, что увидит заказчик: обшивка, окна, кровля; каркас в разрезе только в «Каркас».
  // «Каркас» — все доски, включая стропила и перекрытие.
  const showRoof = view !== 'sheathing';
  const showFrame = view === 'walls' || view === 'roof';
  const showWalls = view !== 'roof';
  const shell = view === 'house';
  const showSheets = wallSheathing.enabled && view === 'sheathing';

  // «Обшивка» — те же листы, что пойдут в раскладку: полупрозрачная оболочка
  // с проёмами, чтобы было видно и листы, и каркас под ними
  const sheetPanels = showSheets ? <HouseShell project={project} theme={theme} ghost /> : null;

  const dimSoft = isDark ? '#b49cff' : '#6733e0';
  const dims = dimensionAnchors(house, roof);
  return (
    <>
      {/* фон совпадает с подложкой вьюпорта: без «шва» по краям сцены */}
      <color attach="background" args={[isDark ? '#181622' : '#e7e1f6']} />
      <fog attach="fog" args={[isDark ? '#181622' : '#e7e1f6', 30, 66]} />

      {/* трёхточечный свет: ключевой сверху-справа, заполняющий слева, мягкий
          «небесный» сверху. Тени светлее, чтобы дом не выглядел вырезанным */}
      <hemisphereLight
        intensity={isDark ? 1.75 : 0.95}
        color={isDark ? '#cfd2ff' : '#ffffff'}
        groundColor={isDark ? '#2c2938' : '#d6d0e6'}
      />
      <directionalLight
        position={[6.5, 9, 5.5]}
        intensity={isDark ? 2.9 : 2.2}
        color={isDark ? '#fff6e8' : '#fff8ef'}
        castShadow={!lite}
        shadow-mapSize={lite ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0008}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-7, 4.5, -6]} intensity={isDark ? 0.85 : 0.9} color={isDark ? '#a8b4ff' : '#eef2ff'} />
      <pointLight position={[0, 1.6, 0]} intensity={isDark ? 6 : 4} color={isDark ? '#d8ccff' : '#fff2e0'} distance={16} />

      <group position={[0, 0, 0]}>
        <Grid
          args={[60, 60]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor={isDark ? '#2b2739' : '#d5cdea'}
          sectionSize={2.5}
          sectionThickness={1}
          sectionColor={isDark ? '#453a63' : '#b3a5da'}
          fadeDistance={34}
          fadeStrength={1.1}
          infiniteGrid
          position={[0, -0.002, 0]}
        />
        {/* мягкая тень под домом: заземляет модель, не «съедая» светлый фон */}
        <ContactShadows
          position={[0, 0.004, 0]}
          opacity={isDark ? 0.55 : 0.22}
          scale={Math.max(18, Math.max(house.lengthX, house.widthY) * 0.001 * 2.4)}
          blur={2.6}
          far={9}
          resolution={lite ? 512 : 1024}
          color={isDark ? '#000000' : '#5b3aa8'}
        />
        {foundationVisible && foundationMembers.length > 0 && (
          <group>
            <InstancedMembers members={foundationMembers} role="foundation" />
          </group>
        )}
        {shell && <HouseShell project={project} theme={theme} />}
        {/* в разрезе каркаса и в режиме кровли — призрачная оболочка:
            видно и дом, и доски (в «Крыше» — контекст, на чём стоит стропильная система) */}
        {view !== 'house' && view !== 'sheathing' && project.wallSheathing.enabled && (
          <HouseShell project={project} theme={theme} ghost opacity={view === 'roof' ? 0.18 : 0.3} />
        )}
        {showWalls && !shell && (
          <group>
            <InstancedMembers members={wallMembers.filter((m) => m.kind !== 'glass')} role="wall" />
            {showFrame && <Outlines members={wallMembers.filter((m) => m.kind !== 'glass')} color={isDark ? '#d9c6ff' : '#5b34a8'} />}
          </group>
        )}
        {/* обвязка проёмов в готовом доме: без неё окно читалось как дыра со
            стеклом — в «Доме» стены оболочка, а наличник должен остаться */}
        {shell && (
          <group>
            <InstancedMembers members={wallMembers.filter((m) => m.kind === 'window')} role="wall" />
          </group>
        )}
        {/* заполнение проёмов: в режиме «Крыша» стен нет, и стёкла висели бы в воздухе */}
        {glassMembers.length > 0 && view !== 'roof' && view !== 'sheathing' && (
          <group>
            <InstancedMembers members={glassMembers} role="glass" />
          </group>
        )}
        {sheetPanels}
        {/* «Обшивка» — только панели: кровля в этом режиме закрывала скатом
            половину стены и мешала считать листы глазами (showRoof там уже false) */}
        {showRoof && (
          <group>
            {/* стропила, конёк и ригели — только в разрезах «Каркас» и «Крыша».
                В готовом доме они не должны «просвечивать» сквозь кровлю
                пунктирной дорожкой торчащих досок. */}
            {showFrame && view === 'walls' && <InstancedMembers members={floorMembers} role="wall" />}
            {showFrame && <InstancedMembers members={roofFrame} role="wall" />}
            {/* в «Крыше» показываем саму стропильную систему без листа:
                полупрозрачный скат закрывал стропила и читался как серая плита */}
            {/* В «Обшивке» кровля не нужна: там читаются листы, а серый скат
                закрывал половину стены и мешал считать панели глазами. */}
            {/* Скат показываем только в готовом доме. В «Каркасе» полупрозрачный
                лист читался как странное серое пятно над стропилами — там нужны
                сами стропила, обрешётка и фронтоны. */}
            {showRoofSkin && view === 'house' && <RoofSlab p={project} theme={theme} />}
          </group>
        )}

        {/* размеры: линии снаружи свеса, засечки поперёк, выносные линии к углам */}
        {showDimensions && !lite && (
          <group>
            <DimensionLine
              from={[-house.lengthX * S / 2, 0, dims.length.z]}
              to={[house.lengthX * S / 2, 0, dims.length.z]}
              color={dimSoft}
              leaders={[
                { from: [-house.lengthX * S / 2, 0, house.widthY * S / 2], to: [-house.lengthX * S / 2, 0, dims.length.z + 0.12] },
                { from: [house.lengthX * S / 2, 0, house.widthY * S / 2], to: [house.lengthX * S / 2, 0, dims.length.z + 0.12] },
              ]}
            />
            <DimensionLine
              from={[dims.width.x, 0, -house.widthY * S / 2]}
              to={[dims.width.x, 0, house.widthY * S / 2]}
              color={dimSoft}
              leaders={[
                { from: [house.lengthX * S / 2, 0, -house.widthY * S / 2], to: [dims.width.x + 0.12, 0, -house.widthY * S / 2] },
                { from: [house.lengthX * S / 2, 0, house.widthY * S / 2], to: [dims.width.x + 0.12, 0, house.widthY * S / 2] },
              ]}
            />
            <DimensionLine
              from={[dims.height.x, 0, dims.height.z]}
              to={[dims.height.x, house.wallHeight * S, dims.height.z]}
              color={dimSoft}
              leaders={[
                { from: [-house.lengthX * S / 2, 0, dims.height.z], to: [dims.height.x, 0, dims.height.z] },
                { from: [-house.lengthX * S / 2, house.wallHeight * S, house.widthY * S / 2], to: [dims.height.x, house.wallHeight * S, dims.height.z] },
              ]}
            />
          </group>
        )}
      </group>

      {annotations.length > 0 && <Projector items={annotations} host={annotationHost} occluder={occluder} />}

      <OrbitControls
        makeDefault
        enablePan
        minPolarAngle={0.05}
        maxPolarAngle={Math.PI / 2 - 0.02}
        minDistance={3}
        maxDistance={40}
        autoRotate={autoRotate}
        autoRotateSpeed={0.9}
        target={[0, 1.2, 0]}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        enableDamping
        dampingFactor={0.08}
      />
      {!lite && (
        <GizmoHelper alignment="bottom-right" margin={[gizmo, gizmo]}>
          <GizmoViewport
            axisColors={['#ff8fb1', '#6ee7b7', '#a78bfa']}
            labelColor={theme === 'dark' ? '#e9e3ff' : '#2a1b4d'}
          />
        </GizmoHelper>
      )}
      <directionalLight position={[0, 20, 0]} intensity={0.35} color={isDark ? '#ffffff' : '#fffaf2'} />
    </>
  );
}

export default function HouseModel({
  project,
  members,
  theme,
  view,
  showLabels = true,
  showRoofSkin = true,
  showDimensions = true,
  autoRotate = false,
  className,
}: {
  project: Project;
  members: Member[];
  theme: 'dark' | 'light';
  view: 'house' | 'walls' | 'roof' | 'sheathing';
  showLabels?: boolean;
  showRoofSkin?: boolean;
  showDimensions?: boolean;
  autoRotate?: boolean;
  className?: string;
}) {
  const gizmo = useGizmoMargin();
  const lite = useLite();
  const annotationHost = useRef<HTMLDivElement>(null);
  // габариты модели в метрах — по ним камера вписывает дом в кадр на любом экране
  const model = useMemo(() => {
    const L = project.house.lengthX * 0.001;
    const W = project.house.widthY * 0.001;
    const H = project.house.wallHeight * 0.001;
    const rise = project.roof.enabled ? (W / 2) * Math.tan((project.roof.slope * Math.PI) / 180) : 0;
    const hx = L / 2 + 0.35;
    const hz = W / 2 + 0.35;
    const hy = H + rise;
    return {
      radius: Math.sqrt(hx * hx + hy * hy + hz * hz),
      center: [0, hy * 0.42, 0] as [number, number, number],
      diag: Math.max(L, W),
      house: project.house,
      roof: project.roof,
      wallHeight: H,
      rise,
    };
  }, [project.house, project.roof]);
  // габарит дома для проверки перекрытия подписей: чуть меньше самого дома,
  // чтобы подписи, стоящие на земле у угла, не считались «за домом»
  const occluder = useMemo(() => {
    const L = project.house.lengthX * 0.001;
    const W = project.house.widthY * 0.001;
    const H = project.house.wallHeight * 0.001 + model.rise;
    return new THREE.Box3(
      new THREE.Vector3(-L / 2 + 0.05, 0, -W / 2 + 0.05),
      new THREE.Vector3(L / 2 - 0.05, H - 0.05, W / 2 - 0.05),
    );
  }, [project.house, model.rise]);

  const dims = dimensionAnchors(model.house, model.roof);
  const dimColor = theme === 'dark' ? '#b49cff' : '#6733e0';
  // подписи собираем один раз: оси A…D на земле, «конёк» над коньком, три размера
  const annotations = useMemo(() => {
    const out: Annotation[] = [];
    // на телефоне размеры и буквы осей не показываем: они перекрывают дом,
    // а сама сцена рисуется без размерных линий (lite)
    if (lite) return out;
    if (showLabels) {
      for (const a of axisAnchors(model.house, model.roof)) {
        out.push({ key: `axis-${a.text}`, pos: a.pos, text: a.text, variant: 'axis' });
      }
      // «конёк» без цифры висел над домом как случайное слово: теперь подпись
      // несёт высоту конька и стоит вплотную к нему, а не в воздухе
      if (model.roof.enabled) {
        // подпись ставим у торца конька, а не над серединой дома: так она читается
        // как выноска на чертеже и не «висит» над скатом в воздухе
        const gable = (model.roof.gableOverhang ?? 0) * 0.001;
        // отметка от 0.000 (уровень чистого пола): так её пишут в проекте
        const riseText = `${(model.wallHeight + model.rise).toFixed(2).replace('.', ',')} м`;
        out.push({
          key: 'peak',
          pos: [0, model.wallHeight + model.rise + 0.06, gable + 0.08],
          text: `конёк +${riseText}`,
          variant: 'peak',
        });
      }
    }
    if (showDimensions) {
      out.push(
        { key: 'dim-l', pos: [0, 0, dims.length.z], text: `${model.house.lengthX} мм`, variant: 'dim', color: dimColor },
        { key: 'dim-w', pos: [dims.width.x, 0, 0], text: `${model.house.widthY} мм`, variant: 'dim', color: dimColor },
        { key: 'dim-h', pos: [dims.height.x, model.wallHeight / 2, dims.height.z], text: `${model.house.wallHeight} мм`, variant: 'dim', color: dimColor },
      );
    }
    return out;
  }, [lite, showLabels, showDimensions, model, dims, dimColor]);

  return (
    <div className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas
        // three r187: PCFSoftShadowMap удалён — используем PCF, на телефоне basic
        shadows={lite ? 'basic' : true}
        dpr={lite ? [1, 1.5] : [1, 2]}
        performance={{ min: 0.5 }}
        resize={{ debounce: { scroll: 50, resize: 120 } }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: [model.diag * 1.6, model.diag * 1.2, model.diag * 2], fov: 40, near: 0.1, far: 400 }}
      >
        <Suspense fallback={null}>
          <FitCamera radius={model.radius} center={model.center} onDistance={() => undefined} />
          <Scene
            project={project}
            members={members}
            theme={theme}
            view={view}
            showRoofSkin={showRoofSkin}
            showDimensions={showDimensions}
            autoRotate={autoRotate}
            gizmo={gizmo}
            lite={lite}
            annotations={annotations}
            annotationHost={annotationHost}
            occluder={occluder}
          />
        </Suspense>
      </Canvas>
      {annotations.length > 0 && <AnnotationLayer ref={annotationHost} items={annotations} />}
    </div>
  );
}
