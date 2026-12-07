import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  ContactShadows,
  Html,
  Grid,
  GizmoHelper,
  GizmoViewport,
} from '@react-three/drei';
import * as THREE from 'three';
import type { Member, Project, WallId } from '../lib/types';
import { roofGeometry } from '../lib/geometry';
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
    cam.position.copy(dir.multiplyScalar(dist)).add(new THREE.Vector3(...center));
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
  lumberA: new THREE.MeshStandardMaterial({ color: '#c8a97e', roughness: 0.82, metalness: 0.04 }),
  lumberB: new THREE.MeshStandardMaterial({ color: '#bda076', roughness: 0.82, metalness: 0.04 }),
  roofFrame: new THREE.MeshStandardMaterial({ color: '#b39670', roughness: 0.82, metalness: 0.04 }),
  // остекление: лёгкая голубая дымка, а не яркая фиолетовая плита
  deck: new THREE.MeshStandardMaterial({ color: '#cfc4b4', roughness: 0.92, metalness: 0.02 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: '#9fc4ff',
    transparent: true,
    opacity: 0.22,
    roughness: 0.06,
    metalness: 0.2,
    transmission: 0.6,
    thickness: 0.3,
    side: THREE.DoubleSide,
  }),
  roofDark: new THREE.MeshStandardMaterial({
    color: '#3d3168',
    roughness: 0.55,
    metalness: 0.25,
    side: THREE.DoubleSide,
  }),
  roofLight: new THREE.MeshStandardMaterial({
    color: '#a78bfa',
    roughness: 0.55,
    metalness: 0.25,
    side: THREE.DoubleSide,
  }),
  foundation: new THREE.MeshStandardMaterial({ color: '#b3aeb8', roughness: 0.95, metalness: 0.02 }),
  foundationDark: new THREE.MeshStandardMaterial({ color: '#39363d', roughness: 0.95, metalness: 0.02 }),
};

function MemberMesh({ m, theme }: { m: Member; theme: 'dark' | 'light' }) {
  const isRoof = m.kind === 'roof';
  const isGlass = m.kind === 'glass';
  const isDeck = m.kind === 'frame';
  const frameKind = m.kind === 'rafter' || m.kind === 'ridge' || m.kind === 'joist' || m.kind === 'collar';
  const material = isGlass
    ? MAT.glass
    : isDeck
      ? MAT.deck
    : isRoof
      ? theme === 'dark'
        ? MAT.roofDark
        : MAT.roofLight
      : frameKind
        ? MAT.roofFrame
        : (m.wall as WallId) === 'B' || (m.wall as WallId) === 'D'
          ? MAT.lumberB
          : MAT.lumberA;

  const rot = m.rot
    ? (new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(m.rot.axis[0], m.rot.axis[1], m.rot.axis[2]),
          m.rot.angle,
        ),
      ))
    : undefined;

  return (
    <mesh
      geometry={UNIT_BOX}
      scale={[Math.max(m.s[0] * S, 0.001), Math.max(m.s[1] * S, 0.001), Math.max(m.s[2] * S, 0.001)]}
      position={[m.c[0] * S, m.c[1] * S, m.c[2] * S]}
      rotation={rot}
      castShadow={!isGlass && !isRoof}
      receiveShadow
      material={material}
    />
  );
}

export function RoofSlab({ p, theme }: { p: Project; theme: 'dark' | 'light' }) {
  const rg = roofGeometry(p.house, p.board, p.roof);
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
  const lift = ((p.roof.rafterHeight / 2) / Math.cos(slope) + 24 / 2 + 6) * S;
  const yMid = (rg.topOfWall + rg.rise) * S - (Math.sin(slope) * rg.rafterLen * S) / 2 + lift;
  const isDark = theme === 'dark';

  // скат: длина по коньку, толщина листа и длина по уклону; поворот вокруг
  // горизонтальной оси наклоняет его ровно по геометрии крыши
  const flap = (side: 1 | -1) => (
    <group key={side} position={[0, yMid, (side * runOut) / 2]} rotation={[side * slope, 0, 0]}>
      {/* верхнее покрытие */}
      <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
        <boxGeometry args={[rg.ridgeLen * S, 0.024, rg.rafterLen * S]} />
        <meshStandardMaterial
          color={isDark ? '#4a4658' : '#8d8798'}
          roughness={0.62}
          metalness={0.18}
        />
      </mesh>
      {/* подшивка снизу: тёмная, чтобы сквозь свес не «светилась» яркая изнанка */}
      <mesh position={[0, -0.012, 0]} receiveShadow>
        <boxGeometry args={[rg.ridgeLen * S, 0.02, rg.rafterLen * S]} />
        <meshStandardMaterial color={isDark ? '#2a2733' : '#bdb7c9'} roughness={0.95} />
      </mesh>
    </group>
  );

  // конёк прикрывает стык скатов — крыша выглядит кровлей, а не двумя досками
  const cap = (
    <mesh position={[0, (rg.topOfWall + rg.rise) * S + 0.02, 0]} castShadow>
      <boxGeometry args={[rg.ridgeLen * S, 0.07, 0.36]} />
      <meshStandardMaterial color={isDark ? '#5b5768' : '#767082'} roughness={0.5} metalness={0.3} />
    </mesh>
  );

  const body = (
    <group>
      {[-1, 1].map((side) => flap(side as 1 | -1))}
      {cap}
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

function Label({ position, text, tone = 'violet' }: { position: [number, number, number]; text: string; tone?: string }) {
  // размер в пикселях постоянный: подпись читается и вблизи, и издалека,
  // но никогда не раздувается на пол-экрана
  return (
    <Html position={position} center zIndexRange={[0, 1]} style={{ pointerEvents: 'none' }}>
      <div
        style={{
          padding: '1px 6px',
          borderRadius: 5,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.04em',
          lineHeight: 1.4,
          color: tone === 'violet' ? '#f4efff' : 'rgba(15,12,24,0.92)',
          background: tone === 'violet' ? 'rgba(90,58,200,0.82)' : 'rgba(238,233,250,0.92)',
          border: '1px solid rgba(190,175,235,0.5)',
          boxShadow: '0 2px 8px -4px rgba(0,0,0,0.6)',
          whiteSpace: 'nowrap',
          userSelect: 'none',
        }}
      >
        {text}
      </div>
    </Html>
  );
}

function DimensionLine({
  from,
  to,
  label,
  color,
}: {
  from: [number, number, number];
  to: [number, number, number];
  label: string;
  color: string;
}) {
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...from),
      new THREE.Vector3(...to),
    ]);
    return g;
  }, [from, to]);
  const mid: [number, number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  return (
    <group>
      <primitive object={new THREE.Line(line, new THREE.LineBasicMaterial({ color }))} />
      <mesh position={from}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={to}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <Html position={mid} center zIndexRange={[0, 1]} style={{ pointerEvents: 'none' }}>
        <div
          style={{
            padding: '1px 6px',
            borderRadius: 5,
            fontSize: 11,
            fontWeight: 700,
            lineHeight: 1.4,
            color,
            background: 'rgba(12,10,22,0.72)',
            border: `1px solid ${color}66`,
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {label}
        </div>
      </Html>
    </group>
  );
}

function Scene({
  project,
  members,
  theme,
  view,
  showLabels,
  showRoofSkin,
  showDimensions,
  autoRotate,
  gizmo,
  lite,
}: {
  project: Project;
  members: Member[];
  theme: 'dark' | 'light';
  view: 'house' | 'walls' | 'roof' | 'sheathing';
  showLabels: boolean;
  showRoofSkin: boolean;
  showDimensions: boolean;
  autoRotate: boolean;
  gizmo: number;
  lite: boolean;
}) {
  const { house, roof, wallSheathing } = project;
  const isDark = theme === 'dark';
  const rg = roofGeometry(house, project.board, roof);

  const wallMembers = members.filter((m) => m.kind !== 'roof' && m.wall);
  const glassMembers = members.filter((m) => m.kind === 'glass');
  // Детали разложены по узлам явной меткой: иначе лаги пола (kind 'joist')
  // попадали в «Крышу» и висели под скатом вместо потолочных балок.
  const roofMembers = members.filter((m) => m.layer === 'roof' || (!m.wall && !m.layer && m.kind !== 'pile' && m.kind !== 'foundation'));
  const foundationMembers = members.filter((m) => m.layer === 'foundation' || m.kind === 'pile' || m.kind === 'foundation');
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

  const dim = isDark ? '#a880ff' : '#6a1dda';
  const dimSoft = isDark ? 'rgba(168,128,255,0.5)' : 'rgba(106,29,218,0.45)';

  return (
    <>
      <color attach="background" args={[isDark ? '#0b0913' : '#f4f1fd']} />
      <fog attach="fog" args={[isDark ? '#0b0913' : '#f4f1fd', 16, 46]} />

      <hemisphereLight
        intensity={isDark ? 0.75 : 1.0}
        color={isDark ? '#e8e4f6' : '#ffffff'}
        groundColor={isDark ? '#1b1729' : '#cdc6e0'}
      />
      <directionalLight
        position={[7, 12, 6]}
        intensity={isDark ? 1.5 : 2.0}
        color={isDark ? '#fffdf8' : '#fff8ef'}
        castShadow={!lite}
        shadow-mapSize={lite ? [512, 512] : [2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0006}
      />
      {/* подсветка нейтральная: фиолетовые лампы красили дерево в розовый, а кровлю в синий */}
      <directionalLight position={[-8, 6, -7]} intensity={isDark ? 0.42 : 0.5} color={isDark ? '#b9b2e8' : '#ffffff'} />
      <pointLight position={[0, 2.4, 0]} intensity={isDark ? 3.2 : 2.2} color={isDark ? '#cfc6ff' : '#fff6ec'} distance={14} />

      <group position={[0, 0, 0]}>
        <Grid
          args={[60, 60]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor={isDark ? '#2a2246' : '#d8cff2'}
          sectionSize={2.5}
          sectionThickness={1}
          sectionColor={isDark ? '#4a3a7d' : '#b7a4e6'}
          fadeDistance={28}
          fadeStrength={1.4}
          infiniteGrid
          position={[0, -0.002, 0]}
        />
        <ContactShadows
          position={[0, 0.001, 0]}
          opacity={isDark ? 0.6 : 0.35}
          scale={26}
          blur={2.6}
          far={6}
          resolution={1024}
          color={isDark ? '#000000' : '#4a2b8f'}
        />
        {foundationVisible && foundationMembers.length > 0 && (
          <group>
            {foundationMembers.map((m) => (
              <mesh key={m.id} position={[m.c[0] * S, m.c[1] * S, m.c[2] * S]} receiveShadow>
                <boxGeometry args={[m.s[0] * S, m.s[1] * S, m.s[2] * S]} />
                <primitive object={isDark ? MAT.foundationDark : MAT.foundation} attach="material" />
              </mesh>
            ))}
          </group>
        )}
        {shell && <HouseShell project={project} theme={theme} />}
        {/* в разрезе каркаса — призрачная оболочка: видно и дом, и доски */}
        {view === 'walls' && project.wallSheathing.enabled && (
          <HouseShell project={project} theme={theme} ghost />
        )}
        {showWalls && !shell && (
          <group>
            {wallMembers
              .filter((m) => m.kind !== 'glass')
              .map((m) => (
                <MemberMesh key={m.id} m={m} theme={theme} />
              ))}
            {showFrame && <Outlines members={wallMembers.filter((m) => m.kind !== 'glass')} color={isDark ? '#d9c6ff' : '#5b34a8'} />}
          </group>
        )}
        {glassMembers.length > 0 && (
          <group>
            {glassMembers.map((m) => (
              <MemberMesh key={m.id} m={m} theme={theme} />
            ))}
          </group>
        )}
        {sheetPanels}
        {showRoof && (
          <group>
            {/* стропила, конёк и ригели — только в разрезах «Каркас» и «Крыша».
                В готовом доме они не должны «просвечивать» сквозь кровлю
                пунктирной дорожкой торчащих досок. */}
            {showFrame && view === 'walls' && floorMembers.map((m) => <MemberMesh key={m.id} m={m} theme={theme} />)}
            {showFrame &&
              roofFrame.map((m) => <MemberMesh key={m.id} m={m} theme={theme} />)}
            {showRoofSkin && <RoofSlab p={project} theme={theme} />}
          </group>
        )}

        {/* буквы осей — только на большом экране: на телефоне они перекрывают дом */}
        {showLabels && !lite && (
          <group>
            <Label position={[0, 0.12, (-house.widthY / 2 - 0.55) * 1]} text="A" />
            <Label position={[(-house.lengthX / 2 - 0.55) * 1, 0.12, 0]} text="B" />
            <Label position={[0, 0.12, (house.widthY / 2 + 0.55) * 1]} text="C" />
            <Label position={[(house.lengthX / 2 + 0.55) * 1, 0.12, 0]} text="D" />
            <Label position={[0.9, house.wallHeight * S + rg.rise * S + 0.35, 0]} text="КОНЁК" tone="dark" />
          </group>
        )}

        {/* dimensions */}
        {showDimensions && !lite && <group>
          <DimensionLine
            from={[(-house.lengthX / 2) * S, 0, (house.widthY / 2 + 0.9) * 1]}
            to={[(house.lengthX / 2) * S, 0, (house.widthY / 2 + 0.9) * 1]}
            label={`${house.lengthX} мм`}
            color={dimSoft}
          />
          <DimensionLine
            from={[(house.lengthX / 2 + 0.9) * 1, 0, (-house.widthY / 2) * S]}
            to={[(house.lengthX / 2 + 0.9) * 1, 0, (house.widthY / 2) * S]}
            label={`${house.widthY} мм`}
            color={dimSoft}
          />
          <DimensionLine
            from={[(-house.lengthX / 2 - 0.4) * 1, 0, -house.widthY / 2 * S]}
            to={[(-house.lengthX / 2 - 0.4) * 1, house.wallHeight * S, -house.widthY / 2 * S]}
            label={`${house.wallHeight} мм`}
            color={dimSoft}
          />
        </group>}
      </group>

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
      <directionalLight position={[0, 20, 0]} intensity={0.4} color={dim} />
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
  const diag = Math.max(project.house.lengthX, project.house.widthY) * 0.001;
  const gizmo = useGizmoMargin();
  const lite = useLite();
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
    };
  }, [project.house.lengthX, project.house.widthY, project.house.wallHeight, project.roof.enabled, project.roof.slope]);
  void diag;
  return (
    <div className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas
        shadows={lite ? 'basic' : 'soft'}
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
            showLabels={showLabels}
            showRoofSkin={showRoofSkin}
            showDimensions={showDimensions}
            autoRotate={autoRotate}
            gizmo={gizmo}
            lite={lite}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
