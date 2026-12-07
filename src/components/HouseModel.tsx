import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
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

/** Материалы создаём один раз: 300 деталей — это 300 мешей, а не 900 материалов. */
const MAT = {
  lumberA: new THREE.MeshStandardMaterial({ color: '#c8a97e', roughness: 0.82, metalness: 0.04 }),
  lumberB: new THREE.MeshStandardMaterial({ color: '#bda076', roughness: 0.82, metalness: 0.04 }),
  roofFrame: new THREE.MeshStandardMaterial({ color: '#b39670', roughness: 0.82, metalness: 0.04 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: '#7c3aed',
    transparent: true,
    opacity: 0.3,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.7,
    thickness: 0.4,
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
  foundation: new THREE.MeshStandardMaterial({ color: '#b9b3d6', roughness: 0.9, metalness: 0.05 }),
  foundationDark: new THREE.MeshStandardMaterial({ color: '#3a3560', roughness: 0.9, metalness: 0.05 }),
};

function MemberMesh({ m, theme }: { m: Member; theme: 'dark' | 'light' }) {
  const isRoof = m.kind === 'roof';
  const isGlass = m.kind === 'glass';
  const frameKind = m.kind === 'rafter' || m.kind === 'ridge' || m.kind === 'joist' || m.kind === 'collar';
  const material = isGlass
    ? MAT.glass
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
  void theme;
  const rg = roofGeometry(p.house, p.board, p.roof);
  const L = p.house.lengthX;
  const slope = (p.roof.slope * Math.PI) / 180;
  const eave = p.roof.eaveOverhang;
  const gable = p.roof.gableOverhang;
  const mat = (
    <meshStandardMaterial
      color={theme === 'dark' ? '#4b3a86' : '#a78bfa'}
      roughness={0.42}
      metalness={0.42}
      side={THREE.DoubleSide}
      envMapIntensity={0.8}
    />
  );
  return (
    <group>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[0, (rg.topOfWall + rg.rise / 2) * S, (side * (rg.run + eave)) / 2 * S]}
          rotation={[side * slope, 0, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[(L + gable * 2) * S, 0.035, (rg.rafterLen + 40) * S]} />
          {mat}
        </mesh>
      ))}
    </group>
  );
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
  return (
    <Html position={position} center distanceFactor={14} zIndexRange={[0, 1]}>
      <div
        style={{
          padding: '3px 8px',
          borderRadius: 8,
          fontSize: 12,
          fontWeight: 800,
          letterSpacing: '0.04em',
          color: 'white',
          background: tone === 'violet' ? 'rgba(124,46,245,0.9)' : 'rgba(20,16,36,0.82)',
          border: '1px solid rgba(200,175,255,0.35)',
          boxShadow: '0 8px 20px -10px rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)',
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
      <Html position={mid} center distanceFactor={18} zIndexRange={[0, 1]}>
        <div
          style={{
            padding: '2px 7px',
            borderRadius: 6,
            fontSize: 11,
            fontWeight: 700,
            color,
            background: 'rgba(10,8,20,0.65)',
            border: `1px solid ${color}55`,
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
  const roofMembers = members.filter((m) => !m.wall && m.kind !== 'pile' && m.kind !== 'foundation');
  const foundationMembers = members.filter((m) => m.kind === 'pile' || m.kind === 'foundation');
  const roofSkin = roofMembers.filter((m) => m.kind === 'roof');
  const roofFrame = roofMembers.filter((m) => m.kind !== 'roof');
  const wallSheets = roofSkin.filter((m) => m.kind === 'roof');

  const showRoof = view === 'house' || view === 'roof';
  const showWalls = view !== 'roof';
  const showSheets = wallSheathing.enabled && (view === 'house' || view === 'sheathing');

  const sheetPanels = useMemo(() => {
    if (!showSheets) return null;
    const L = house.lengthX;
    const W = house.widthY;
    const H = house.wallHeight;
    const t = 0.02;
    const matProps = {
      color: '#8f52ff',
      transparent: true,
      opacity: view === 'sheathing' ? 0.38 : 0.14,
      roughness: 0.3,
      metalness: 0.05,
      side: THREE.DoubleSide,
    } as const;
    return (
      <group>
        <mesh position={[0, (H / 2) * S, (-W / 2 - 30) * S]}>
          <boxGeometry args={[L * S, H * S, t]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0, (H / 2) * S, (W / 2 + 30) * S]}>
          <boxGeometry args={[L * S, H * S, t]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[(-L / 2 - 30) * S, (H / 2) * S, 0]}>
          <boxGeometry args={[t, H * S, W * S]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[(L / 2 + 30) * S, (H / 2) * S, 0]}>
          <boxGeometry args={[t, H * S, W * S]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      </group>
    );
  }, [house, showSheets, view]);

  const dim = isDark ? '#a880ff' : '#6a1dda';
  const dimSoft = isDark ? 'rgba(168,128,255,0.5)' : 'rgba(106,29,218,0.45)';

  return (
    <>
      <color attach="background" args={[isDark ? '#0b0913' : '#f4f1fd']} />
      <fog attach="fog" args={[isDark ? '#0b0913' : '#f4f1fd', 16, 46]} />

      <hemisphereLight
        intensity={isDark ? 0.55 : 0.95}
        color={isDark ? '#b9a3ff' : '#ffffff'}
        groundColor={isDark ? '#1a1230' : '#cfc4ee'}
      />
      <directionalLight
        position={[7, 12, 6]}
        intensity={isDark ? 2.1 : 2.4}
        color={isDark ? '#cbb6ff' : '#fff6ec'}
        castShadow={!lite}
        shadow-mapSize={lite ? [512, 512] : [2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0006}
      />
      <directionalLight position={[-8, 6, -7]} intensity={isDark ? 1.1 : 0.7} color="#7c3aed" />
      <pointLight position={[0, 2, 0]} intensity={isDark ? 12 : 6} color="#a855f7" distance={12} />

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
        {foundationMembers.length > 0 && (
          <group>
            {foundationMembers.map((m) => (
              <mesh key={m.id} position={[m.c[0] * S, m.c[1] * S, m.c[2] * S]} receiveShadow>
                <boxGeometry args={[m.s[0] * S, m.s[1] * S, m.s[2] * S]} />
                <primitive object={isDark ? MAT.foundationDark : MAT.foundation} attach="material" />
              </mesh>
            ))}
          </group>
        )}
        {showWalls && (
          <group>
            {wallMembers.map((m) => (
              <MemberMesh key={m.id} m={m} theme={theme} />
            ))}
            <Outlines members={wallMembers} color={isDark ? '#d9c6ff' : '#5b34a8'} />
          </group>
        )}
        {sheetPanels}
        {showRoof && (
          <group>
            {roofFrame.map((m) => (
              <MemberMesh key={m.id} m={m} theme={theme} />
            ))}
            {showRoofSkin &&
              wallSheets.map((m) => (
                <mesh
                  key={`skin-${m.id}`}
                  position={[m.c[0] * S, m.c[1] * S, m.c[2] * S]}
                  rotation={
                    m.rot
                      ? (new THREE.Euler().setFromQuaternion(
                          new THREE.Quaternion().setFromAxisAngle(
                            new THREE.Vector3(m.rot.axis[0], m.rot.axis[1], m.rot.axis[2]),
                            m.rot.angle,
                          ),
                        ))
                      : undefined
                  }
                  receiveShadow
                >
                  <boxGeometry args={[m.s[0] * S, m.s[1] * S, m.s[2] * S]} />
                  <meshStandardMaterial
                    color={theme === 'dark' ? '#3d3168' : '#a78bfa'}
                    roughness={0.55}
                    metalness={0.25}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              ))}
          </group>
        )}

        {/* wall labels */}
        {showLabels && (
          <group>
            <Label position={[0, 0.12, (-house.widthY / 2 - 0.55) * 1]} text="A" />
            <Label position={[(-house.lengthX / 2 - 0.55) * 1, 0.12, 0]} text="B" />
            <Label position={[0, 0.12, (house.widthY / 2 + 0.55) * 1]} text="C" />
            <Label position={[(house.lengthX / 2 + 0.55) * 1, 0.12, 0]} text="D" />
            <Label position={[0.9, house.wallHeight * S + rg.rise * S + 0.35, 0]} text="КОНЁК" tone="dark" />
          </group>
        )}

        {/* dimensions */}
        {showDimensions && <group>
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
      <GizmoHelper alignment="bottom-right" margin={[gizmo, gizmo]}>
        <GizmoViewport
          axisColors={['#ff6b9d', '#4ade9b', '#8f52ff']}
          labelColor={theme === 'dark' ? '#e9e3ff' : '#2a1b4d'}
        />
      </GizmoHelper>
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
  // на телефоне камера ближе и выше: дом крупный в кадре, крыша не срезана
  const cam: [number, number, number] = lite
    ? [diag * 0.98, diag * 0.78, diag * 1.08]
    : [diag * 1.15, diag * 0.82, diag * 1.3];
  return (
    <div className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas
        shadows={lite ? 'basic' : 'soft'}
        dpr={lite ? [1, 1.5] : [1, 2]}
        performance={{ min: 0.5 }}
        resize={{ debounce: { scroll: 50, resize: 120 } }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: cam, fov: lite ? 42 : 38, near: 0.1, far: 200 }}
      >
        <Suspense fallback={null}>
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
