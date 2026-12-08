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
  foundation: new THREE.MeshStandardMaterial({ color: '#a9a6ae', roughness: 0.95, metalness: 0.02 }),
  foundationDark: new THREE.MeshStandardMaterial({ color: '#4a4752', roughness: 0.95, metalness: 0.02 }),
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
      {/* лист кровли: сверху металл, снизу — матовый подшивочный слой */}
      <mesh position={[0, 0.012, 0]} castShadow={!ghost} receiveShadow>
        <boxGeometry args={[rg.ridgeLen * S, 0.024, rg.rafterLen * S]} />
        <meshStandardMaterial
          color={isDark ? '#6f6c7e' : '#9aa1b2'}
          roughness={0.34}
          metalness={0.55}
          side={THREE.DoubleSide}
          transparent={ghost}
          opacity={ghost ? 0.22 : 1}
          depthWrite={!ghost}
        />
      </mesh>
      {!ghost && (
        <mesh position={[0, -0.012, 0]} receiveShadow>
          <boxGeometry args={[rg.ridgeLen * S, 0.02, rg.rafterLen * S]} />
          <meshStandardMaterial color={isDark ? '#2a2833' : '#b3aec4'} roughness={0.95} metalness={0.02} />
        </mesh>
      )}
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

function Label({
  position,
  text,
  tone = 'violet',
  soft = false,
}: {
  position: [number, number, number];
  text: string;
  tone?: 'violet' | 'dark';
  /** приглушённая подпись осей: не спорит с моделью */
  soft?: boolean;
}) {
  const dark = tone === 'violet';
  const color = soft ? 'var(--text-mute)' : dark ? '#f6f2ff' : '#1a1526';
  const bg = soft
    ? 'color-mix(in oklab, var(--panel-solid) 82%, transparent)'
    : dark
      ? 'rgba(96,62,208,0.92)'
      : 'rgba(248,245,255,0.94)';
  return (
    <Html position={position} center zIndexRange={[0, 1]} style={{ pointerEvents: 'none' }}>
      <div
        style={{
          padding: soft ? '0 5px' : '1px 7px',
          borderRadius: 6,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.06em',
          lineHeight: 1.5,
          color,
          background: bg,
          border: `1px solid ${soft ? 'var(--border)' : 'rgba(190,175,235,0.5)'}`,
          boxShadow: soft ? 'none' : '0 2px 10px -4px rgba(0,0,0,0.55)',
          whiteSpace: 'nowrap',
          userSelect: 'none',
          textTransform: soft ? 'none' : 'none',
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
      <primitive object={new THREE.Line(line, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 }))} />
      {/* засечки на концах: линия читается как размер, а не как провод */}
      <mesh position={from}>
        <boxGeometry args={[0.16, 0.012, 0.012]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
      <mesh position={to}>
        <boxGeometry args={[0.16, 0.012, 0.012]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
      <Html position={mid} center zIndexRange={[0, 1]} style={{ pointerEvents: 'none' }}>
        <div
          style={{
            padding: '1px 7px',
            borderRadius: 6,
            fontSize: 11,
            fontWeight: 700,
            lineHeight: 1.5,
            color,
            background: 'color-mix(in oklab, var(--panel-solid) 90%, transparent)',
            border: `1px solid ${color}55`,
            boxShadow: '0 2px 10px -4px rgba(0,0,0,0.5)',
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
            {showRoofSkin && <RoofSlab p={project} theme={theme} ghost={view !== 'house'} />}
          </group>
        )}

        {/* буквы осей — только на большом экране: на телефоне они перекрывают дом */}
        {showLabels && !lite && (
          <group>
            {axisAnchors(house).map((a) => (
              <Label key={a.text} position={a.pos} text={a.text} soft />
            ))}
            <Label
              position={[0, house.wallHeight * S + rg.rise * S + 0.24, 0]}
              text="конёк"
              tone="dark"
            />
          </group>
        )}

        {/* dimensions */}
        {showDimensions && !lite && <group>
          <DimensionLine
            from={[-house.lengthX * S / 2, 0, dims.length.z]}
            to={[house.lengthX * S / 2, 0, dims.length.z]}
            label={`${house.lengthX} мм`}
            color={dimSoft}
          />
          <DimensionLine
            from={[dims.width.x, 0, -house.widthY * S / 2]}
            to={[dims.width.x, 0, house.widthY * S / 2]}
            label={`${house.widthY} мм`}
            color={dimSoft}
          />
          <DimensionLine
            from={[dims.height.x, 0, dims.height.z]}
            to={[dims.height.x, house.wallHeight * S, dims.height.z]}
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
