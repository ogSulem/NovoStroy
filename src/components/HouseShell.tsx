import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Project } from '../lib/types';
import { openingRect, wallFrames } from '../lib/geometry';
import { wallOutlines } from '../lib/shell';

const S = 0.001;
const THICK = 48; // мм: толщина оболочки (ОСП + фасад)

/**
 * Оболочка дома для режима «Дом»: стены с настоящими проёмами и фронтонами.
 * Проёмы вырезаются из плоскости стены, поэтому окна и двери читаются как окна
 * и двери, а внутрь не «просвечивает» каркас.
 */
export default function HouseShell({
  project,
  theme,
  ghost = false,
  opacity,
}: {
  project: Project;
  theme: 'dark' | 'light';
  /** полупрозрачная оболочка: видно каркас, но дом читается целиком */
  ghost?: boolean;
  /** своя прозрачность призрачной оболочки (в «Крыше» — совсем лёгкая) */
  opacity?: number;
}) {
  const meshes = useMemo(() => {
    const { house, openings, roof } = project;
    const out: THREE.Mesh[] = [];

    for (const o of wallOutlines(house, roof, openings, openingRect)) {
      const f = wallFrames(house).find((x) => x.id === o.id)!;
      const shape = new THREE.Shape();
      o.points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
      shape.closePath();
      // Проёмы вырезаются прямоугольниками, уже поджатыми внутрь контура:
      // общая вершина с контуром или с соседним проёмом рвёт триангуляцию,
      // и стена «исчезает» — в готовом доме это выглядело дырой под кровлей.
      for (const hole of o.holes) {
        const path = new THREE.Path();
        path.moveTo(hole.x, hole.y);
        path.lineTo(hole.x + hole.w, hole.y);
        path.lineTo(hole.x + hole.w, hole.y + hole.h);
        path.lineTo(hole.x, hole.y + hole.h);
        path.closePath();
        shape.holes.push(path);
      }

      const geo = new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false });

      // оси стены: X — вдоль стены, Y — вверх, Z — нормаль к стене (outward)
      const X = new THREE.Vector3(...f.dir);
      const Y = new THREE.Vector3(0, 1, 0);
      const Z = new THREE.Vector3().crossVectors(X, Y);
      const outward = new THREE.Vector3(...f.normal).dot(Z) > 0;
      geo.scale(S, S, S);

      const m = new THREE.Mesh(geo);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      // геометрия начинается в угле стены (local x = 0) — ставим её ровно в этот угол
      m.position.set(f.origin[0] * S, 0, f.origin[2] * S);
      // оболочка всегда снаружи каркаса: наружу — от плоскости, внутрь — сдвигом на толщину
      if (!outward) m.position.add(Z.clone().multiplyScalar(-THICK * S));
      out.push(m);
    }
    return out;
  }, [project]);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        // светлый фасад в обеих темах: дом должен читаться как дом,
        // а не растворяться в тёмном фоне сцены
        // в светлой теме фасад чуть темнее фона: стена должна читаться силуэтом,
        // а не растворяться в подложке
        color: theme === 'dark' ? '#e8e2f6' : '#fdfbff',
        roughness: 0.88,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: ghost,
        opacity: ghost ? (opacity ?? 0.34) : 1,
        depthWrite: !ghost,
      }),
    [theme, ghost, opacity],
  );

  useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes]);

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} material={material} />
      ))}
    </group>
  );
}
